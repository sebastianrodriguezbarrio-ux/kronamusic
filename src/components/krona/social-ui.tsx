import { AudioWaveform, Disc3, Instagram, Music2, Youtube, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArtistProfileSheet } from "./profiles";
import { ME_ID, type Artist } from "@/lib/krona/data";
import { isOnline, socialLinks, type SocialPlatform } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { useConnection } from "@/lib/krona/connectivity";

const ICONS: Record<SocialPlatform, LucideIcon> = {
  spotify: Disc3,
  instagram: Instagram,
  tiktok: Music2,
  youtube: Youtube,
  bandlab: AudioWaveform,
};

export function SocialLinkChips({ links, className, ownerId }: { links?: Partial<Record<SocialPlatform, string>> | undefined; className?: string; ownerId?: string }) {
  const { recordProfileStat, requireNetwork } = useKrona();
  const list = socialLinks(links);
  if (!list.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {list.map((l) => {
        const Icon = ICONS[l.platform];
        return (
          <a
            key={l.url}
            href={l.url}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`Abrir ${l.label}`}
            onClick={(event) => {
              if (!requireNetwork()) { event.preventDefault(); return; }
              window.__lovableEvents?.track?.("project.social_link_clicked", { platform: l.platform });
              if (ownerId) recordProfileStat("taps", ownerId);
            }}
            className="pressable inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-bold hover:border-primary"
          >
            <Icon className="size-4 text-primary" /> {l.label}
          </a>
        );
      })}
    </div>
  );
}

export function artistLinks(a: Artist) {
  return "links" in a ? (a as { links?: Partial<Record<SocialPlatform, string>> }).links : undefined;
}
export function artistOnline(a: Artist | null | undefined, now = Date.now()) {
  if (!a) return false;
  if (a.id === ME_ID) return true;
  const seen = "lastSeen" in a ? (a as { lastSeen?: number }).lastSeen : undefined;
  return isOnline(seen, now);
}

export function OnlineDot({ online, className }: { online: boolean; className?: string }) {
  const connected = useConnection();
  const present = connected && online;
  return (
    <span
      role="img"
      aria-label={present ? "En línea" : "Desconectado"}
      className={cn(
        "inline-block size-3 rounded-full ring-2 ring-background",
        present ? "bg-online" : "bg-offline",
        className,
      )}
    />
  );
}

const Ctx = createContext<(id: string) => void>(() => {});
export const useOpenProfile = () => useContext(Ctx);

/** Mounted once in AppShell: tapping any name or photo opens that person's profile from anywhere. */
export function ProfileViewerProvider({ children }: { children: ReactNode }) {
  const { artist, user, recordProfileStat } = useKrona();
  const navigate = useNavigate();
  const [id, setId] = useState<string | null>(null);
  const open = useCallback(
    (next: string) => {
      if (next === ME_ID || next === user?.uid) void navigate({ to: "/perfil" });
      else {
        setId(next);
        window.__lovableEvents?.track?.("project.profile_viewed", {});
        recordProfileStat("visits", next);
      }
    },
    [navigate, user?.uid, recordProfileStat],
  );
  return (
    <Ctx.Provider value={open}>
      {children}
      <ArtistProfileSheet artist={id ? artist(id) : null} onClose={() => setId(null)} />
    </Ctx.Provider>
  );
}

/** Wraps a name or avatar so tapping it opens the person's profile. */
export function ProfileTap({ id, children, className, label }: { id: string; children: ReactNode; className?: string; label?: string }) {
  const open = useOpenProfile();
  return (
    <button
      type="button"
      aria-label={label ? `Ver perfil de ${label}` : "Ver perfil"}
      className={cn("pressable inline-flex min-w-0 items-center gap-2 text-left", className)}
      onClick={(e) => {
        e.stopPropagation();
        open(id);
      }}
    >
      {children}
    </button>
  );
}
