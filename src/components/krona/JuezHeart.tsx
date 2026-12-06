import { cn } from "@/lib/utils";

/** KRONA's own Juez heart: an angular, crown-cut heart with a pulse line, not the stock emoji. */
export function JuezHeart({ className, filled = true }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("inline-block size-[1em] shrink-0 align-[-0.125em] text-primary", className)}>
      <path
        d="M12 21 3.2 12.4A5 5 0 0 1 2 9.2L3.6 4.4 7.4 6.6 9.6 3 12 6l2.4-3 2.2 3.6 3.8-2.2L22 9.2a5 5 0 0 1-1.2 3.2Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M6 12h3l1.5-2.5L13 15l1.6-3H18" fill="none" stroke={filled ? "#0A0A0A" : "currentColor"} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
