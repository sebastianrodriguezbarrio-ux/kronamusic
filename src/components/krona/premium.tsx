import {
  BadgeCheck,
  Ban,
  Clapperboard,
  Coins,
  Crown,
  Headphones,
  Infinity as InfinityIcon,
  Mic2,
  Play,
  Sparkles,
  Ticket,
  Video,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Switch } from "@/components/ui/switch";
import {
  AD_REWARD_DAILY_LIMIT,
  AD_REWARD_KRONES,
  checkRewardAd,
  FREE_DAILY_UPLOADS,
  showsAds,
  uploadsLeft,
  VERIFIED_MONTHLY_KRONES,
  VERIFIED_PRICE_LABEL,
} from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

import { Coin, KButton, Sheet } from "./ui";

/* ---------- Fake sponsors ---------- */

const SPONSORS = [
  {
    brand: "Estudio Nébula",
    line: "Graba tu próximo tema desde $15/h",
    cta: "Reservar sesión",
    icon: Mic2,
    tone: "bg-chart-5/15 text-chart-5",
  },
  {
    brand: "Audífonos VOLT",
    line: "Bajos que se sienten. 20% off con KRONA",
    cta: "Ver oferta",
    icon: Headphones,
    tone: "bg-chart-3/15 text-chart-3",
  },
  {
    brand: "Festival Asfalto 2026",
    line: "Entradas a la venta · cartel 100% urbano",
    cta: "Comprar entradas",
    icon: Ticket,
    tone: "bg-hot/15 text-hot",
  },
  {
    brand: "BeatLab Pro",
    line: "Más de 5.000 beats libres de regalías",
    cta: "Explorar beats",
    icon: Clapperboard,
    tone: "bg-gold/15 text-gold",
  },
] as const;

function sponsor(slot: number) {
  return SPONSORS[slot % SPONSORS.length]!;
}

function AdTag() {
  return (
    <span className="rounded-full border border-border-strong px-2 py-0.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
      Anuncio
    </span>
  );
}

/* ---------- In-scroll ads ---------- */

/** Full-height ad that sits between feed cards; scrolling stays free. */
export function FeedAdCard({ slot }: { slot: number }) {
  const { setVerifiedOpen } = useKrona();
  const s = sponsor(slot);
  const Icon = s.icon;
  return (
    <article
      className="flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-border bg-card p-5"
      aria-label="Anuncio"
    >
      <div className="flex items-center justify-between">
        <AdTag />
        <span className="text-[11px] text-muted-foreground">Patrocinado</span>
      </div>
      <div className="flex flex-col items-center text-center">
        <span className={cn("flex size-24 items-center justify-center rounded-[28px]", s.tone)}>
          <Icon className="size-11" />
        </span>
        <p className="mt-5 font-display text-xl font-bold">{s.brand}</p>
        <p className="mt-2 max-w-[240px] text-sm text-muted-foreground">{s.line}</p>
        <KButton variant="outline" className="mt-5">
          {s.cta}
        </KButton>
      </div>
      <button
        type="button"
        onClick={() => setVerifiedOpen(true)}
        className="pressable flex items-center justify-center gap-1.5 text-xs font-bold text-primary"
      >
        <BadgeCheck className="size-4" /> Quita los anuncios con Verificado
      </button>
    </article>
  );
}

/** Compact ad row for lists (rankings, etc.). */
export function InlineAd({ slot }: { slot: number }) {
  const { setVerifiedOpen } = useKrona();
  const s = sponsor(slot + 1);
  const Icon = s.icon;
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-dashed border-border-strong bg-card p-3"
      aria-label="Anuncio"
    >
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", s.tone)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="truncate">{s.brand}</span> <AdTag />
        </p>
        <p className="truncate text-xs text-muted-foreground">{s.line}</p>
      </div>
      <button
        type="button"
        onClick={() => setVerifiedOpen(true)}
        aria-label="Quitar anuncios"
        className="shrink-0 text-muted-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

/** Ad shown while a track is uploading. */
export function UploadAdBlock() {
  const [slot] = useState(() => Math.floor(Math.random() * SPONSORS.length));
  const s = sponsor(slot);
  const Icon = s.icon;
  return (
    <div className="rounded-2xl border border-border bg-elevated p-4" aria-label="Anuncio">
      <div className="mb-3 flex items-center justify-between">
        <AdTag />
        <span className="text-[11px] text-muted-foreground">Se cierra al terminar la subida</span>
      </div>
      <div className="flex items-center gap-3">
        <span
          className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl", s.tone)}
        >
          <Icon className="size-7" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm font-bold">{s.brand}</p>
          <p className="text-xs text-muted-foreground">{s.line}</p>
        </div>
      </div>
    </div>
  );
}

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
  const { verified, rewardAds, claimRewardAd, showAd } = useKrona();
  const now = useNow(rewardAds.lastAt !== null);
  if (!showsAds(verified)) return null;
  const check = checkRewardAd(rewardAds, now);
  const left = AD_REWARD_DAILY_LIMIT - rewardAds.count;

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
          {check.ok
            ? `Te quedan ${left} de ${AD_REWARD_DAILY_LIMIT} hoy`
            : check.reason === "limit"
              ? "Límite diario alcanzado · vuelve mañana"
              : `Disponible en ${mmss(check.waitMs)} · ${left} restantes hoy`}
        </p>
      </div>
      <KButton
        size="sm"
        disabled={!check.ok}
        onClick={() =>
          showAd({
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
  const { ad, finishAd, cancelAd, overlay, setVerifiedOpen } = useKrona();
  const total = ad?.seconds ?? 5;
  const [left, setLeft] = useState(total);
  const [slot, setSlot] = useState(0);

  useEffect(() => {
    if (!ad) return;
    setLeft(total);
    setSlot(Math.floor(Math.random() * SPONSORS.length));
    const id = setInterval(() => setLeft((l) => (l <= 1 ? (clearInterval(id), 0) : l - 1)), 1000);
    return () => clearInterval(id);
  }, [ad, total]);

  if (!ad || !overlay) return null;
  const s = sponsor(slot);
  const Icon = s.icon;
  const done = left === 0;

  return createPortal(
    <div
      className="animate-fade absolute inset-0 z-[70] flex flex-col bg-background"
      role="dialog"
      aria-label="Anuncio"
    >
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3">
        <div className="flex items-center gap-2">
          <AdTag />
          <span className="text-xs font-semibold text-muted-foreground">{ad.reason}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            // Closing early skips the reward.
            if (done) finishAd();
            else cancelAd();
          }}
          aria-label="Cerrar anuncio"
          className="flex h-8 min-w-8 items-center justify-center rounded-full bg-elevated px-2 text-xs font-bold text-muted-foreground"
        >
          {done ? <X className="size-4" /> : left}
        </button>
      </div>
      <div className="h-1 bg-foreground/10">
        <div
          className="h-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${((total - left) / Math.max(1, total)) * 100}%` }}
        />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <span className={cn("flex size-32 items-center justify-center rounded-[36px]", s.tone)}>
          <Icon className="size-14" />
        </span>
        <p className="mt-6 font-display text-2xl font-bold">{s.brand}</p>
        <p className="mt-2 text-sm text-muted-foreground">{s.line}</p>
        <KButton variant="outline" className="mt-6">
          {s.cta}
        </KButton>
      </div>
      <div className="space-y-2 px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
        <KButton size="lg" className="w-full" disabled={!done} onClick={finishAd}>
          {done ? ad.finishLabel : `Espera ${left}s…`}
        </KButton>
        <button
          type="button"
          onClick={() => {
            cancelAd();
            setVerifiedOpen(true);
          }}
          className="w-full py-2 text-xs font-bold text-primary"
        >
          Sin anuncios con Verificado · {VERIFIED_PRICE_LABEL}/mes
        </button>
      </div>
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
            onClick={() => setVerifiedOpen(false)}
          >
            Listo
          </KButton>
        ) : (
          <KButton
            size="lg"
            className="w-full"
            onClick={() => {
              setVerified(true);
              setVerifiedOpen(false);
            }}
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

        <p className="text-center text-[11px] text-muted-foreground">
          La insignia de Verificado solo se obtiene con la suscripción. No se puede ganar ni comprar
          con Krones.
        </p>

        <label className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border-strong p-4">
          <span>
            <span className="block text-sm font-bold">Modo de prueba</span>
            <span className="block text-xs text-muted-foreground">
              Activa o desactiva Verificado para ver cómo cambia la app. No se cobra nada.
            </span>
          </span>
          <Switch
            checked={verified}
            onCheckedChange={setVerified}
            aria-label="Simular Verificado"
          />
        </label>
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
