import { Notifications } from "./Notifications";
import { WelcomeSheet } from "./WelcomeSheet";
import { OfflineNotice } from "./OfflineNotice";
import { Link, useRouterState } from "@tanstack/react-router";
import { Crown, Flame, Medal, MessageCircle, Mic, Pause, Play, Trophy, Users, X, Heart, Headphones } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { formatCount, formatTime, ME_ID } from "@/lib/krona/data";
import { isTabAdDue, nextStreak, type Streak } from "@/lib/krona/rules";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

import { AdPlayer, VerifiedSheet, WalletSheet } from "./premium";
import { ProfileViewerProvider } from "./social-ui";
import { AuthSheet, LoginScreen } from "./cloud";
import { StudioExpress } from "./StudioExpress";
import { Coin, KAvatar } from "./ui";
import { ApkDownloadLink } from "./AndroidUpdate";

const NAV_TABS = [
  { to: "/", label: "Arena", icon: Flame },
  { to: "/rankings", label: "Rankings", icon: Trophy },
  { to: "/juez", label: "Juez", icon: Crown },
  { to: "/liga", label: "Liga", icon: Medal },
  { to: "/comunidad", label: "Comunidad", icon: Users },
  { to: "/estudio", label: "Estudio", icon: Mic },
  { to: "/mensajes", label: "Mensajes", icon: MessageCircle },
  { to: "/perfil", label: "Perfil", icon: null },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { setOverlay, user } = useKrona();
  const locked = import.meta.env.MODE !== "test" && !user;
  const inConversation = /^\/mensajes\/.+/.test(pathname);
  const inStudio = pathname === "/estudio" || pathname.startsWith("/estudio/");
  const immersive = inConversation || inStudio;
  useTabSwitchAds(pathname);
  useStartupPermissions();
  useLoginStreak(!!user);

  if (locked)
    return (
      <div className="stage flex min-h-dvh items-center justify-center md:p-6">
        <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-background md:h-[min(880px,calc(100dvh-48px))] md:max-w-[440px] md:rounded-[32px] md:border md:border-border-strong md:phone-shadow">
          <OfflineNotice />
          <div className="z-30 flex shrink-0 justify-end bg-background px-4 pt-[max(env(safe-area-inset-top),1rem)] md:contents">
            <ApkDownloadLink className="md:fixed md:right-6 md:top-6" />
          </div>
          <LoginScreen />
          <Toasts />
          <div
            ref={setOverlay}
            className="pointer-events-none absolute inset-0 z-50 *:pointer-events-auto"
          />
        </div>
      </div>
    );

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-background">
      <ProfileViewerProvider>
        {!inStudio && <SideNav pathname={pathname} />}
        {inStudio && <QuietPlayer />}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <OfflineNotice />
          {!immersive && <Header />}
          <main className="relative min-h-0 flex-1 overflow-hidden">
            <div key={pathname} className="animate-screen h-full">
              {children}
            </div>
          </main>
          {!immersive && <MiniPlayer />}
          {!immersive && <BottomNav pathname={pathname} />}
        </div>
        <Toasts />
        <StudioExpress />
        <VerifiedSheet />
        <Notifications />
        <WelcomeSheet />
        <WalletSheet />
        <AdPlayer />
        <AuthSheet />
      </ProfileViewerProvider>
      <div
        ref={setOverlay}
        className="pointer-events-none absolute inset-0 z-50 *:pointer-events-auto"
      />
    </div>
  );
}

/** Counts consecutive days the signed-in user opens the app. */
function useLoginStreak(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    try {
      const prev = JSON.parse(localStorage.getItem("krona_streak") ?? "null") as Streak | null;
      localStorage.setItem("krona_streak", JSON.stringify(nextStreak(prev, new Date())));
    } catch {
      /* ignore */
    }
  }, [signedIn]);
}

/** Ask once for persistent storage (saved songs); the microphone is requested only when recording. */
function useStartupPermissions() {
  useEffect(() => {
    const KEY = "krona_perms_asked_v1";
    if (localStorage.getItem(KEY)) return;
    const t = setTimeout(async () => {
      localStorage.setItem(KEY, "1");
      try {
        await navigator.storage?.persist?.();
      } catch {
        /* not supported */
      }
    }, 1500);
    return () => clearTimeout(t);
  }, []);
}

/** Free users see a simulated ad every 15 tab changes. */
function useTabSwitchAds(pathname: string) {
  const { verified, showAd } = useKrona();
  const tab = pathname.split("/")[1] ?? "";
  const last = useRef(tab);
  const switches = useRef(0);
  useEffect(() => {
    if (tab === last.current) return;
    last.current = tab;
    switches.current += 1;
    if (isTabAdDue(switches.current, verified))
      showAd({ reason: "Pausa publicitaria", finishLabel: "Continuar", seconds: 4 });
  }, [tab, verified, showAd]);
}

function Header() {
  const { krones, setWalletOpen } = useKrona();
  return (
    <header className="z-20 flex shrink-0 items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2 md:border-b md:border-border md:px-6 md:py-3">
      <Link to="/" className="flex items-center gap-1.5 md:hidden" aria-label="KRONA inicio">
        <span className="font-display text-[22px] font-black tracking-tight">
          KR<span className="text-primary text-glow">O</span>NA
        </span>
      </Link>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
        <ApkDownloadLink />
        <button
          type="button"
          onClick={() => setWalletOpen(true)}
          className="pressable flex h-9 items-center gap-1.5 rounded-full border border-border-strong bg-card pr-3 pl-1.5"
          aria-label={`${krones} Krones`}
        >
          <Coin className="size-6 text-[11px]" />
          <span key={krones} className="animate-pop font-display text-sm font-bold tabular-nums">
            {krones >= 10_000 ? formatCount(krones) : krones}
          </span>
          <span className="text-xs font-semibold text-muted-foreground">Krones</span>
        </button>
      </div>
    </header>
  );
}

function SideNav({ pathname }: { pathname: string }) {
  const { chats, artist } = useKrona();
  const unread = chats.reduce((n, c) => n + c.unread, 0);
  const me = artist(ME_ID);

  return (
    <aside className="hidden md:flex md:w-[220px] md:shrink-0 md:flex-col md:border-r md:border-border md:bg-card/60">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link to="/" className="flex items-center gap-1.5" aria-label="KRONA inicio">
          <span className="font-display text-[22px] font-black tracking-tight">
            KR<span className="text-primary text-glow">O</span>NA
          </span>
        </Link>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2" aria-label="Navegación principal">
        <ul className="flex flex-col gap-1">
          {NAV_TABS.map((t) => {
            const active = t.to === "/" ? pathname === "/" : pathname.startsWith(t.to);
            const Icon = t.icon;
            return (
              <li key={t.to}>
                <Link
                  to={t.to}
                  aria-label={t.label}
                  className={cn(
                    "pressable flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold transition-colors",
                    active
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  <span className="relative shrink-0">
                    {Icon ? (
                      <Icon className="size-5" strokeWidth={active ? 2.5 : 2} />
                    ) : (
                      <KAvatar
                        artist={me}
                        size={20}
                        className={cn(active && "ring-2 ring-primary")}
                      />
                    )}
                    {t.to === "/mensajes" && unread > 0 && (
                      <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-black text-primary-foreground">
                        {unread}
                      </span>
                    )}
                  </span>
                  <span className="truncate">{t.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  const { chats, artist } = useKrona();
  const unread = chats.reduce((n, c) => n + c.unread, 0);
  const me = artist(ME_ID);

  return (
    <nav className="glass z-20 shrink-0 border-t border-border pb-[max(env(safe-area-inset-bottom),3rem)] md:hidden">
      <ul className="grid grid-cols-8">
        {NAV_TABS.map((t) => {
          const active = t.to === "/" ? pathname === "/" : pathname.startsWith(t.to);
          const Icon = t.icon;
          return (
            <li key={t.to}>
              <Link
                to={t.to}
                aria-label={t.label}
                className={cn(
                  "pressable relative flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[9px] font-bold",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0 h-0.5 w-8 rounded-full bg-primary transition-opacity",
                    active ? "glow opacity-100" : "opacity-0",
                  )}
                />
                <span className="relative">
                  {Icon ? (
                    <Icon className="size-[22px]" strokeWidth={active ? 2.5 : 2} />
                  ) : (
                    <KAvatar
                      artist={me}
                      size={22}
                      className={cn(active && "ring-2 ring-primary")}
                    />
                  )}
                  {t.to === "/mensajes" && unread > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-black text-primary-foreground">
                      {unread}
                    </span>
                  )}
                </span>
                <span className="flex h-6 w-full items-start justify-center overflow-hidden font-sans text-center text-[8px] leading-3">{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The studio takes the whole screen, so a song left playing is closed on entry. */
function QuietPlayer() {
  const { songId, close } = usePlayer();
  const open = useRef(songId);
  open.current = songId;
  useEffect(() => {
    if (open.current) close();
  }, [close]);
  return null;
}

function MiniPlayer() {
  const { songId, mode, playing, position, duration, toggle, setMode, seek, close } = usePlayer();
  const { song, artist } = useKrona();
  const s = songId ? song(songId) : undefined;
  if (!s) return null;
  const a = artist(s.artistId);
  const pct = duration ? position / duration : 0;
  const offset = mode === "snippet" ? s.snippetStart : 0;

  return (
    <div className="animate-sheet z-10 shrink-0 px-2 pb-2 md:mx-auto md:w-full md:max-w-3xl md:px-4 md:pb-3">
      <div className="overflow-hidden rounded-2xl border border-border-strong bg-elevated">
        <div
          className="group relative h-1.5 cursor-pointer bg-foreground/10"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            seek((e.clientX - r.left) / r.width);
          }}
          role="slider"
          aria-label="Progreso"
          aria-valuenow={Math.round(pct * 100)}
        >
          <div
            className="h-full bg-primary transition-[width] duration-200 ease-linear"
            style={{ width: `${pct * 100}%` }}
          />
        </div>
        <div className="flex items-center gap-2.5 p-2">
          <img src={s.cover} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{s.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {a.name} ·{" "}
              <span className="tabular-nums">
                {formatTime(offset + position)} / {formatTime(offset + duration)}
              </span>
            </p>
          </div>
          {s.mode !== "Demo (Feedback)" && (
            <div className="flex shrink-0 rounded-full bg-background p-0.5 text-[10px] font-bold">
              {(["snippet", "full"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    "h-6 rounded-full px-2 transition-colors",
                    mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                  )}
                >
                  {m === "snippet" ? "30s" : "Completo"}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pausar" : "Reproducir"}
            className="pressable flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            {playing ? (
              <Pause className="size-4 fill-current" />
            ) : (
              <Play className="ml-0.5 size-4 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar reproductor"
            className="shrink-0 text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Toasts() {
  const { toasts } = useKrona();
  return (
    <div className="pointer-events-none absolute inset-x-0 top-14 z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "animate-in fade-in slide-in-from-top-2 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold shadow-lg",
            t.kind === "error"
              ? "border-hot/40 bg-card text-hot"
              : t.kind === "krones"
                ? "glow border-primary/50 bg-card text-primary"
                : "border-border-strong bg-card text-foreground",
          )}
        >
          {t.kind === "krones" && <Coin />}
          {t.kind === "message" && <MessageCircle className="size-4 shrink-0 text-primary" />}
          {t.kind === "like" && <Heart className="size-4 shrink-0 fill-current text-primary" />}
          {t.kind === "follow" && <Headphones className="size-4 shrink-0 text-primary" />}
          {t.text}
        </div>
      ))}
    </div>
  );
}
