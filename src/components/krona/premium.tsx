import { BarChart3 } from "lucide-react";
import { artistDayLabel } from "@/lib/krona/day-label";
import { bestAndWorstDay } from "@/lib/krona/rules";
import { formatCount } from "@/lib/krona/data";
import {
  BadgeCheck,
  Ban,
  Coins,
  Crown,
  Headphones,
  Infinity as InfinityIcon,
  LoaderCircle,
  Mic2,
  Play,
  Sparkles,
  Video,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import {
  AD_REWARD_DAILY_LIMIT,
  AD_REWARD_KRONES,
  checkRewardAd,
  FREE_DAILY_UPLOADS,
  KRONES_PACKS,
  packTotal,
  purchasePack,
  PURCHASES_SOON_MESSAGE,
  showsAds,
  rollRewardAds,
  uploadsLeft,
  VERIFIED_MONTHLY_KRONES,
  VERIFIED_PRICE_LABEL,
} from "@/lib/krona/rules";
import { openAdPrivacy } from "@/lib/admobRewarded";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

import { Coin, KButton, Sheet } from "./ui";

/* ---------- Reward ad ---------- */

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function mmss(ms: number) {
  const t = Math.ceil(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

export function RewardAdCard({ className }: { className?: string }) {
  const { verified, rewardAds, rewardAdsReady, claimRewardAd, showAd, ad, toast, requireNetwork } = useKrona();
  const now = useNow(rewardAds.lastAt !== null);
  if (!showsAds(verified)) return null;
  const check = checkRewardAd(rewardAds, now);
  const current = rollRewardAds(rewardAds, now);
  const left = Math.max(0, AD_REWARD_DAILY_LIMIT - current.count);

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/5 p-3",
        className,
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-lime-gradient text-primary-foreground">
        <Play className="ml-0.5 size-5 fill-current" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Ver anuncio y ganar +{AD_REWARD_KRONES} Krones</p>
        <p className="text-xs text-muted-foreground">
          {!rewardAdsReady
            ? "Comprobando anuncios disponibles…"
            : check.ok
              ? `Te quedan ${left} de ${AD_REWARD_DAILY_LIMIT} cada 24 h`
              : check.reason === "limit"
                ? "Límite alcanzado · se renueva a las 24 h"
                : `Disponible en ${mmss(check.waitMs)} · ${left} restantes`}
        </p>
        <KButton
          variant="ghost"
          size="sm"
          className="mt-1 h-auto px-0 text-xs"
          onClick={() => requireNetwork() &&
            void openAdPrivacy().catch((error: unknown) =>
              toast(
                error instanceof Error ? error.message : "No se pudo abrir la privacidad",
                "info",
              ),
            )
          }
        >
          Privacidad de anuncios
        </KButton>
      </div>
      <KButton
        size="sm"
        disabled={!rewardAdsReady || !check.ok || Boolean(ad)}
        onClick={() =>
          showAd({
            kind: "rewarded",
            reason: "Recompensa",
            finishLabel: `Reclamar +${AD_REWARD_KRONES} Krones`,
            onDone: claimRewardAd,
          })
        }
      >
        Ver
      </KButton>
    </div>
  );
}

/* ---------- Ad player (interstitial) ---------- */

export function AdPlayer() {
  const { ad, overlay } = useKrona();
  if (!ad || !overlay) return null;
  return createPortal(
    <div
      className="absolute inset-0 z-[70] flex flex-col items-center justify-center gap-3 bg-background"
      role="dialog"
      aria-label="Cargando anuncio"
      aria-busy="true"
    >
      <LoaderCircle className="size-8 animate-spin text-primary motion-reduce:animate-none" />
      <p className="text-sm text-muted-foreground">Cargando anuncio…</p>
    </div>,
    overlay,
  );
}

/* ---------- Verified sheet ---------- */

export const VERIFIED_BENEFITS = [
  {
    icon: BadgeCheck,
    title: "Insignia de Verificado exclusiva",
    hint: "Junto a tu nombre en feed, rankings y perfil",
  },
  {
    icon: Coins,
    title: `${VERIFIED_MONTHLY_KRONES.toLocaleString("es")} Krones mensuales`,
    hint: "Para impulsar temas y entrar a duelos",
  },
  {
    icon: InfinityIcon,
    title: "Subidas ilimitadas",
    hint: `Sin el límite diario de ${FREE_DAILY_UPLOADS} pistas`,
  },
  {
    icon: Ban,
    title: "Sin anuncios",
    hint: "Ni en el scroll, ni al cambiar de pestaña, ni al subir",
  },
  { icon: Video, title: "Sube videos", hint: "Opción exclusiva además de audio" },
  {
    icon: BarChart3,
    title: "Analíticas avanzadas",
    hint: "Quién te escucha, tus mejores y peores días y tu semana",
  },
] as const;

export function VerifiedSheet() {
  const { verifiedOpen, setVerifiedOpen, verified, setVerified } = useKrona();
  return (
    <Sheet
      open={verifiedOpen}
      onClose={() => setVerifiedOpen(false)}
      title={verified ? "Tu plan Verificado" : "Obtener Verificado"}
      tall
      footer={
        verified ? (
          <KButton
            size="lg"
            variant="outline"
            className="w-full"
            onClick={() => setVerified(false)}
          >
            Desactivar Verificado (prueba)
          </KButton>
        ) : (
          <KButton
            size="lg"
            className="w-full"
            onClick={() => setVerified(true)}
          >
            <Crown className="size-4" /> Suscribirme por {VERIFIED_PRICE_LABEL}/mes
          </KButton>
        )
      }
    >
      <div className="space-y-5 pt-1">
        <div className="relative overflow-hidden rounded-3xl border border-primary/40 bg-elevated p-5 text-center">
          <div className="pointer-events-none absolute -top-16 left-1/2 size-48 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
          <span className="glow relative mx-auto flex size-16 items-center justify-center rounded-2xl bg-lime-gradient text-primary-foreground">
            <BadgeCheck className="size-9" />
          </span>
          <p className="relative mt-4 font-display text-xl font-black">
            KRONA <span className="text-primary text-glow">Verificado</span>
          </p>
          <p className="relative mt-1 text-xs font-bold tracking-wider text-primary uppercase">
            Exclusivo de la versión de pago
          </p>
          <p className="relative mt-3 font-display text-3xl font-black">
            {VERIFIED_PRICE_LABEL}
            <span className="text-sm font-semibold text-muted-foreground">/mes</span>
          </p>
          {verified && (
            <span className="relative mt-3 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-black text-primary-foreground">
              <Sparkles className="size-3.5" /> Activo
            </span>
          )}
        </div>

        <ul className="space-y-2">
          {VERIFIED_BENEFITS.map((b) => (
            <li
              key={b.title}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <b.icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">{b.title}</span>
                <span className="block text-xs text-muted-foreground">{b.hint}</span>
              </span>
            </li>
          ))}
        </ul>

        {!verified && (
          <p className="rounded-2xl border border-primary/40 bg-primary/5 p-3 text-center text-xs font-bold text-primary">
            Modo de prueba: se activa sin cobro mientras los pagos no estén conectados
          </p>
        )}

        <p className="text-center text-[11px] text-muted-foreground">
          La insignia de Verificado solo se obtiene con la suscripción. No se puede ganar ni comprar
          con Krones.
        </p>
      </div>
    </Sheet>
  );
}

/* ---------- Wallet sheet (Krones) ---------- */

export function WalletSheet() {
  const { walletOpen, setWalletOpen, krones, verified, setVerifiedOpen, uploadQuota } = useKrona();
  const left = uploadsLeft(uploadQuota, verified);
  return (
    <Sheet open={walletOpen} onClose={() => setWalletOpen(false)} title="Tus Krones">
      <div className="space-y-4 pt-1">
        <div className="flex items-center gap-4 rounded-3xl border border-primary/40 bg-elevated p-5">
          <Coin className="size-14 text-xl" />
          <div>
            <p className="font-display text-3xl font-black tabular-nums">
              {krones.toLocaleString("es")}
            </p>
            <p className="text-xs text-muted-foreground">Krones disponibles</p>
          </div>
        </div>
        <RewardAdCard />
        <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-3 text-sm">
          <span className="font-semibold">Subidas de hoy</span>
          <span className="font-display font-bold text-primary">
            {verified
              ? "Ilimitadas"
              : `${left} de ${FREE_DAILY_UPLOADS}${uploadQuota.extra ? ` +${uploadQuota.extra}` : ""} restantes`}
          </span>
        </div>
        <VerifiedPromo
          onOpen={() => {
            setWalletOpen(false);
            setVerifiedOpen(true);
          }}
        />
      </div>
    </Sheet>
  );
}

/** Upsell card (or active status) that opens the Verified sheet. */
export function VerifiedPromo({ onOpen, className }: { onOpen?: () => void; className?: string }) {
  const { verified, setVerifiedOpen } = useKrona();
  const open = onOpen ?? (() => setVerifiedOpen(true));
  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        "pressable flex w-full items-center gap-3 rounded-2xl border p-3 text-left",
        verified ? "border-primary/60 bg-primary/10" : "border-border-strong bg-card",
        className,
      )}
    >
      <span className="glow flex size-11 shrink-0 items-center justify-center rounded-xl bg-lime-gradient text-primary-foreground">
        <BadgeCheck className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">
          {verified ? "Eres Verificado" : "Obtener Verificado"}
        </span>
        <span className="block text-xs text-muted-foreground">
          {verified
            ? "Sin anuncios · subidas ilimitadas · video"
            : `Exclusivo de pago · ${VERIFIED_PRICE_LABEL}/mes · ${VERIFIED_MONTHLY_KRONES.toLocaleString("es")} Krones al mes`}
        </span>
      </span>
      <span className="shrink-0 text-xs font-black text-primary">
        {verified ? "Ver" : "Ver plan"}
      </span>
    </button>
  );
}

const STAT_LABELS = [
  { key: "plays", label: "Escuchas" },
  { key: "visits", label: "Visitas al perfil" },
  { key: "follows", label: "Nuevos seguidores" },
  { key: "taps", label: "Toques en tus redes" },
] as const;

/** Verified-only analytics shown inside the membership sheet. */
export function VerifiedAnalytics() {
  const { weekStats, analytics, artist } = useKrona();
  const now = weekStats(0);
  const last = weekStats(1);
  const { daily, listeners } = analytics();
  const bw = bestAndWorstDay(daily);
  const max = Math.max(1, ...daily.map((d) => d.plays));
  return (
    <section className="space-y-3 rounded-2xl border border-primary/40 bg-card p-4">
      <h3 className="font-display text-sm font-bold">Tus analíticas</h3>
      <div>
        <p className="text-xs font-semibold">Esta semana</p>
        <p className="text-[11px] text-muted-foreground">De lunes a domingo · se reinicia cada lunes</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {STAT_LABELS.map((s) => (
            <div key={s.key} className="rounded-xl border border-border p-3">
              <p className="font-display text-xl font-bold text-primary">{formatCount(now[s.key])}</p>
              <p className="text-xs font-semibold">{s.label}</p>
              <p className="text-[11px] text-muted-foreground">Semana pasada: {formatCount(last[s.key])}</p>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold">Escuchas de los últimos 7 días</p>
        <div className="mt-2 flex h-24 items-end gap-1.5">
          {daily.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] tabular-nums text-muted-foreground">{d.plays}</span>
              <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(4, (d.plays / max) * 64)}px` }} />
              <span className="text-[10px] text-muted-foreground">{artistDayLabel(d.day)}</span>
            </div>
          ))}
        </div>
        {bw && (
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <p className="rounded-xl border border-border p-2">
              📈 Mejor día: <b>{artistDayLabel(bw.best.day)}</b> · {bw.best.plays}
            </p>
            <p className="rounded-xl border border-border p-2">
              📉 Día más bajo: <b>{artistDayLabel(bw.worst.day)}</b> · {bw.worst.plays}
            </p>
          </div>
        )}
      </div>
      <div>
        <p className="text-xs font-semibold">Quién escuchó tus temas</p>
        {listeners.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">Todavía nadie ha escuchado tus temas.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {listeners.slice(0, 20).map((l) => {
              const a = artist(l.id);
              return (
                <li key={l.id} className="flex items-center justify-between text-sm">
                  <span className="truncate">{a?.name ?? "Oyente"}</span>
                  <span className="text-xs text-muted-foreground">{l.plays} escuchas</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ---------- Tienda de Krones ---------- */

export function KronesShop() {
  const { toast, requireNetwork } = useKrona();
  return (
    <section>
      <div className="flex items-center gap-2">
        <Coins className="size-5 text-primary" />
        <h2 className="font-display text-lg font-black">Tienda de Krones</h2>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Combos para impulsar tus temas. Los combos grandes traen Krones de regalo.
      </p>
      <p className="mt-2 text-xs font-bold text-primary">{PURCHASES_SOON_MESSAGE}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {KRONES_PACKS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              if (!requireNetwork()) return;
              const r = purchasePack(p);
              toast(r.message, r.ok ? "success" : "info");
            }}
            className={cn(
              "pressable relative flex flex-col items-start rounded-2xl border bg-elevated p-3 text-left",
              p.tag ? "border-primary/60" : "border-border",
            )}
          >
            {p.tag && (
              <span className="absolute -top-2 right-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-black text-primary-foreground">
                {p.tag}
              </span>
            )}
            <span className="text-xs font-bold text-muted-foreground uppercase">{p.name}</span>
            <span className="mt-1 flex items-center gap-1.5 font-display text-xl font-black">
              <Coin className="size-5 text-[10px]" /> {formatCount(packTotal(p))}
            </span>
            <span className="h-4 text-[11px] font-bold text-primary">
              {p.bonus > 0 ? `+${formatCount(p.bonus)} de regalo` : ""}
            </span>
            <span className="mt-2 w-full rounded-xl bg-primary py-1.5 text-center text-sm font-black text-primary-foreground">
              Comprar {p.priceLabel}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
