import { cva, type VariantProps } from "class-variance-authority";
import {
  Crown,
  Flame,
  Gem,
  Moon,
  Skull,
  Swords,
  X,
  Zap,
  TrendingDown,
  TrendingUp,
  Minus,
  BadgeCheck,
} from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { Artist, Clan, Tone } from "@/lib/krona/data";
import type { Genre } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

/* ---------- Tones ---------- */

export const toneSoft: Record<Tone, string> = {
  lime: "bg-primary/15 text-primary",
  hot: "bg-hot/15 text-hot",
  gold: "bg-gold/15 text-gold",
  sky: "bg-chart-3/15 text-chart-3",
  violet: "bg-chart-5/15 text-chart-5",
};

export const toneRing: Record<Tone, string> = {
  lime: "ring-primary/50",
  hot: "ring-hot/50",
  gold: "ring-gold/50",
  sky: "ring-chart-3/50",
  violet: "ring-chart-5/50",
};

export const genreTone: Record<Genre, Tone> = {
  Trap: "lime",
  Reggaetón: "hot",
  "R&B": "violet",
  Rap: "gold",
  Drill: "sky",
};

/* ---------- Button ---------- */

export const kbutton = cva(
  "pressable inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:brightness-110 glow",
        outline: "border border-border-strong bg-transparent text-foreground hover:bg-accent",
        ghost: "bg-transparent text-foreground hover:bg-accent",
        soft: "bg-elevated text-foreground hover:bg-accent",
        glass: "glass border border-border-strong text-foreground",
        danger: "bg-hot/15 text-hot hover:bg-hot/25",
      },
      size: {
        sm: "h-8 rounded-full px-3 text-xs",
        md: "h-10 rounded-full px-4 text-sm",
        lg: "h-12 rounded-2xl px-5 text-sm",
        icon: "size-10 rounded-full",
        iconSm: "size-8 rounded-full",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export const KButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof kbutton>
>(({ className, variant, size, type = "button", ...props }, ref) => (
  <button ref={ref} type={type} className={cn(kbutton({ variant, size }), className)} {...props} />
));
KButton.displayName = "KButton";

/* ---------- Avatar ---------- */

export function KAvatar({
  artist,
  size = 40,
  ring,
  className,
}: {
  artist: Pick<Artist, "name" | "avatar" | "tone">;
  size?: number;
  ring?: boolean;
  className?: string;
}) {
  const initials = artist.name
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-display font-semibold",
        !artist.avatar && toneSoft[artist.tone],
        ring && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.34 }}
    >
      {artist.avatar ? (
        <img
          src={artist.avatar}
          alt={artist.name}
          className="size-full object-cover"
          loading="lazy"
        />
      ) : (
        initials
      )}
    </span>
  );
}

export function Verified() {
  return (
    <BadgeCheck
      className="size-4 shrink-0 fill-primary text-primary-foreground"
      aria-label="Verificado"
    />
  );
}

/* ---------- Chips ---------- */

export function GenreChip({ genre, className }: { genre: Genre; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        toneSoft[genreTone[genre]],
        className,
      )}
    >
      {genre}
    </span>
  );
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4", className)}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={cn(
            "pressable h-8 shrink-0 rounded-full border px-3.5 text-xs font-semibold",
            o === value
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border-strong bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/* ---------- Segmented control ---------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const idx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div
      role="tablist"
      className={cn("relative grid rounded-full border border-border bg-card p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-primary transition-transform duration-300 ease-out"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${idx * 100}%)`,
        }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative z-10 h-9 rounded-full text-sm font-bold transition-colors",
            o.value === value ? "text-primary-foreground" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Krones coin ---------- */

export function Coin({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-4 items-center justify-center rounded-full bg-primary font-display text-[9px] font-black text-primary-foreground",
        className,
      )}
    >
      K
    </span>
  );
}

/* ---------- Trend ---------- */

export function Trend({ value }: { value: number }) {
  if (value === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-bold text-muted-foreground">
        <Minus className="size-3.5" /> 0
      </span>
    );
  const up = value > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-bold",
        up ? "text-primary" : "text-hot",
      )}
    >
      {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
      {up ? `+${value}` : value}
    </span>
  );
}

/* ---------- Clan badge ---------- */

const badgeIcons = {
  crown: Crown,
  flame: Flame,
  skull: Skull,
  zap: Zap,
  gem: Gem,
  moon: Moon,
  swords: Swords,
};
export const CLAN_BADGES = Object.keys(badgeIcons) as Clan["badge"][];

export function ClanBadge({
  badge,
  tone,
  size = 44,
  className,
}: {
  badge: Clan["badge"];
  tone: Tone;
  size?: number;
  className?: string;
}) {
  const Icon = badgeIcons[badge];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-2xl",
        toneSoft[tone],
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.2} />
    </span>
  );
}

/* ---------- Sheet (renders inside the phone frame) ---------- */

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  tall,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
}) {
  const { overlay } = useKrona();
  if (!open || !overlay) return null;
  return createPortal(
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Cerrar"
        className="animate-fade absolute inset-0 bg-scrim"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={title}
        className={cn(
          "animate-sheet relative flex flex-col rounded-t-[28px] border-t border-border-strong bg-card",
          tall ? "h-[92%]" : "max-h-[88%]",
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-border-strong" />
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h2 className="font-display text-base font-bold">{title}</h2>
          <KButton variant="soft" size="iconSm" onClick={onClose} aria-label="Cerrar">
            <X className="size-4" />
          </KButton>
        </div>
        <div
          className={cn(
            "no-scrollbar flex-1 overflow-y-auto px-5",
            footer ? "pb-5" : "pb-[max(env(safe-area-inset-bottom),3.5rem)]",
          )}
        >
          {children}
        </div>
        {footer && (
          <div className="border-t border-border px-5 pt-3 pb-[max(env(safe-area-inset-bottom),3.5rem)]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    overlay,
  );
}

/* ---------- Form bits ---------- */

export function FieldLabel({ children, required }: { children: ReactNode; required?: boolean }) {
  return (
    <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
      {children}
      {required && <span className="ml-1 text-primary">*</span>}
    </span>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-input bg-elevated px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none";

export function ScreenTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="font-display text-xl font-bold tracking-tight">{children}</h1>
      {action}
    </div>
  );
}
