import { BarChart3 } from "lucide-react";
import { BlockedUsers } from "@/components/krona/SafetyActions";
import { AccountDeletion } from "@/components/krona/AccountDeletion";
import { ApkDownloadLink } from "@/components/krona/AndroidUpdate";
import { StudioMicSetup } from "@/components/krona/StudioMicSetup";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Camera,
  ExternalLink,
  Handshake,
  Mic,
  Pause,
  Play,
  Rocket,
  Settings,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  ClanBadge,
  Coin,
  FieldLabel,
  GenreChip,
  inputClass,
  KAvatar,
  KButton,
  kbutton,
  Sheet,
  toneSoft,
  Verified,
} from "@/components/krona/ui";
import { PeopleSheet } from "@/components/krona/profiles";
import { SocialLinkChips } from "@/components/krona/social-ui";
import { TrackCredits } from "@/components/krona/TrackCredits";
import { achievementIcons } from "@/components/krona/achievements";
import { KronesShop, RewardAdCard, VerifiedAnalytics, VerifiedPromo } from "@/components/krona/premium";
import { EqBars } from "@/components/krona/Waveform";
import { Switch } from "@/components/ui/switch";
import { formatCount, ME_ID, type Tone } from "@/lib/krona/data";
import { duelWins, publishedAgo, topSongs, isSongArtist, type Streak } from "@/lib/krona/rules";
import { useKrona, usePlayer, type Profile } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { StudioLibrary } from "@/components/krona/StudioLibrary";
import { queueLibraryItem } from "@/lib/studio/session";

export const Route = createFileRoute("/perfil")({
  head: () => ({
    meta: [
      { title: "Mi perfil · KRONA" },
      {
        name: "description",
        content: "Tu perfil de artista en KRONA: temas, logros, clan y saldo de Krones.",
      },
      { property: "og:title", content: "Mi perfil · KRONA" },
      { property: "og:description", content: "Perfil de artista urbano emergente en KRONA." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Perfil,
});

const PROMO_PACKS = [
  { cost: 50, label: "Chispa", reach: "≈ 2K oyentes · 24 h" },
  { cost: 100, label: "Impulso", reach: "≈ 5K oyentes · 3 días" },
  { cost: 250, label: "Corona", reach: "≈ 15K oyentes · 7 días + portada en Arena" },
];

function Perfil() {
  const [shopOpen, setShopOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<"temas" | "estudio">("temas");
  const krona = useKrona();
  const {
    artist,
    krones,
    songs,
    clans,
    myClanId,
    profile,
    updateProfile,
    boostSong,
    removeSong,
    setCommunityTab,
    verified,
    setWalletOpen,
    setStudioOpen,
    toast,
  } = krona;
  const player = usePlayer();
  const navigate = useNavigate();
  const me = artist(ME_ID);
  const clan = clans.find((c: { id: string }) => c.id === myClanId);
  const mySongs = songs.filter((s) => isSongArtist(s, ME_ID));
  const totalPlays = mySongs.reduce((n: number, s: { plays: number }) => n + s.plays, 0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [peopleList, setPeopleList] = useState<"seguidos" | "seguidores" | null>(null);
  const followedArtists = krona.artists.filter((a) => krona.following.has(a.id));
  const [promoteId, setPromoteId] = useState<string | null>(null);
  const [pack, setPack] = useState(100);
  const [achId, setAchId] = useState<string | null>(null);
  const [streak, setStreak] = useState(1);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("krona_streak") ?? "null") as Streak | null;
      if (v?.count) setStreak(v.count);
    } catch {
      /* ignore */
    }
  }, []);
  const totalLikes = mySongs.reduce((n: number, s: { likes: number }) => n + s.likes, 0);
  const wins = duelWins(
    krona.duels.filter((d) => Date.now() >= d.endsAt),
    new Set(mySongs.map((x) => x.id)),
  );
  const achievements = useMemo(() => {
    const list: {
      id: string;
      label: string;
      desc: string;
      icon: keyof typeof achievementIcons;
      tone: Tone;
      detail?: ReactNode;
    }[] = [];
    const first = [...mySongs].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))[0];
    if (first)
      list.push({
        id: "first",
        label: "Mi primer tema",
        icon: "rocket",
        tone: "sky",
        desc: `Tu primer lanzamiento en KRONA: «${first.title}».`,
        detail: (
          <SongLine
            cover={first.cover}
            title={first.title}
            sub={publishedAgo(first.createdAt, Date.now())}
          />
        ),
      });
    if (wins.length)
      list.push({
        id: "duels",
        label: `${wins.length} ${wins.length === 1 ? "duelo ganado" : "duelos ganados"}`,
        icon: "swords",
        tone: "lime",
        desc: "Tus victorias en la Arena, contra quién fueron y por cuánto ganaste.",
        detail: wins.map((w) => {
          const mine = songs.find((x) => x.id === w.mine);
          const rival = songs.find((x) => x.id === w.rival);
          return (
            <SongLine
              key={w.duelId}
              cover={mine?.cover ?? ""}
              title={`${mine?.title ?? "Tu tema"} vs ${rival?.title ?? "Rival"}`}
              sub={`${rival ? artist(rival.artistId).name : ""} · ganaste por ${w.margin}%`}
            />
          );
        }),
      });
    if (clan)
      list.push({
        id: "clan",
        label: "Miembro de clan",
        icon: "shield",
        tone: "violet",
        desc: `Eres parte del clan ${clan.name}.`,
      });
    if (totalPlays > 0)
      list.push({
        id: "plays",
        label: `${formatCount(totalPlays)} reproducciones`,
        icon: "headphones",
        tone: "lime",
        desc: `Tus ${mySongs.length} ${mySongs.length === 1 ? "tema suma" : "temas suman"} ${totalPlays.toLocaleString("es")} reproducciones en total.`,
      });
    list.push({
      id: "streak",
      label: `Racha ${streak} ${streak === 1 ? "día" : "días"}`,
      icon: "flame",
      tone: "hot",
      desc: `Llevas ${streak} ${streak === 1 ? "día" : "días"} seguidos entrando a KRONA. Si fallas un día, vuelves a empezar desde el día 1.`,
    });
    const top = topSongs(mySongs);
    if (top.length)
      list.push({
        id: "top",
        label: "Top 10",
        icon: "trophy",
        tone: "gold",
        desc: "Tus temas con más reproducciones.",
        detail: top.map((t, i) => (
          <SongLine
            key={t.id}
            cover={t.cover}
            title={`${i + 1}. ${t.title}`}
            sub={`${formatCount(t.plays)} reproducciones`}
          />
        )),
      });
    return list;
  }, [mySongs, wins, clan, totalPlays, streak, songs, artist]);
  const ach = achievements.find((a) => a.id === achId);
  const promoteSong = mySongs.find((s: { id: string }) => s.id === promoteId);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteSong = mySongs.find((s: { id: string }) => s.id === deleteId);
  const bannerInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const pickImage = (key: "avatar" | "banner", file: File | undefined) => {
    if (!file) return;
    toast("Subiendo foto…", "info");
    void krona.uploadImage(file).then(
      (url) => {
        updateProfile({ ...profile, [key]: url });
        toast(key === "avatar" ? "Foto de perfil guardada" : "Banner guardado");
      },
      () => toast("No se pudo guardar la foto", "info"),
    );
  };

  return (
    <div className="no-scrollbar h-full overflow-y-auto pb-6">
      {/* Banner */}
      <div className="relative h-36 md:h-48 xl:h-56">
        {profile.banner ? (
          <img src={profile.banner} alt="Banner del perfil" className="size-full object-cover" />
        ) : (
          <div className="size-full bg-elevated" />
        )}
        <div className="bg-banner-fade absolute inset-0" />
        <input
          ref={bannerInput}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Elegir banner"
          onChange={(e) => pickImage("banner", e.target.files?.[0])}
        />
        <KButton
          variant="glass"
          size="sm"
          className="absolute top-3 left-3 md:left-6"
          onClick={() => bannerInput.current?.click()}
        >
          <Camera className="size-4" /> Banner
        </KButton>
        <KButton
          variant="glass"
          size="icon"
          className="absolute top-3 right-3 md:right-6"
          aria-label="Ajustes del perfil"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings className="size-5" />
        </KButton>
        <div className="absolute right-3 bottom-3 z-20 flex gap-2 md:right-6">
          <KButton variant="glass" size="sm" aria-label="Abrir tienda de Krones" onClick={() => setShopOpen(true)}>
            <ShoppingBag className="size-4" /> Tienda
          </KButton>
          {verified && (
            <KButton
              variant="glass"
              size="sm"
              aria-label="Ver mis analíticas"
              onClick={() => setAnalyticsOpen(true)}
            >
              <BarChart3 className="size-4" /> Analíticas
            </KButton>
          )}
        </div>
        <Sheet open={shopOpen} onClose={() => setShopOpen(false)} title="Tienda de Krones">
          <KronesShop />
        </Sheet>
        <Sheet open={analyticsOpen} onClose={() => setAnalyticsOpen(false)} title="Tus analíticas" tall>
          <VerifiedAnalytics />
        </Sheet>
      </div>

      <div className="relative -mt-12 px-4 md:px-6 xl:mx-auto xl:max-w-6xl">
        <div className="flex items-end justify-between">
          <div className="relative">
            <KAvatar artist={me} size={92} ring />
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Elegir foto de perfil"
              onChange={(e) => pickImage("avatar", e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              aria-label="Cambiar foto de perfil"
              className="pressable absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground"
            >
              <Camera className="size-4" />
            </button>
          </div>
        </div>

        <div className="mt-3">
          <h1 className="flex items-center gap-1.5 font-display text-2xl font-bold tracking-tight">
            {profile.name} {verified && <Verified />}
          </h1>
          <p className="text-sm text-muted-foreground">
            {profile.handle} · {profile.city}
          </p>
          {clan ? (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pr-3 pl-1">
              <ClanBadge badge={clan.badge} tone={clan.tone} size={24} className="rounded-full" />
              <span className="text-xs font-bold">{clan.name}</span>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Sin clan</p>
          )}
          {profile.bio && (
            <p className="mt-3 text-sm leading-relaxed text-foreground/85 md:max-w-2xl">{profile.bio}</p>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2 md:max-w-2xl md:flex-row">
          <div className="flex flex-1 gap-2">
            <KButton
              size="lg"
              className="flex-1"
              onClick={() => {
                setCommunityTab("colaboraciones");
                void navigate({ to: "/comunidad" });
              }}
            >
              <Handshake className="size-4" /> Colaborar
            </KButton>
            <KButton variant="outline" size="lg" className="flex-1" onClick={() => void navigate({ to: "/estudio" })}>Estudio KRONA</KButton>
          </div>
          <KButton variant="soft" size="lg" className="w-full md:w-auto md:flex-1" onClick={() => setStudioOpen(true)}>
            <Rocket className="size-4" /> Nuevo lanzamiento
          </KButton>
        </div>

        <SocialLinkChips links={{ ...profile.links, bandlab: "" }} className="mt-3" />

        <div className="mt-4 space-y-2 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
          <VerifiedPromo />
          <RewardAdCard />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 md:gap-3">
          {[
            { v: formatCount(totalLikes), l: "likes" },
            { v: formatCount(totalPlays), l: "reproducciones" },
            { v: String(wins.length), l: "duelos ganados" },
          ].map((s) => (
            <div key={s.l} className="rounded-2xl border border-border bg-card py-3 text-center">
              <p className="font-display text-base font-bold">{s.v}</p>
              <p className="text-[10px] text-muted-foreground">{s.l}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex border-y border-border py-3">
          <KButton
            variant="ghost"
            className="h-auto flex-1 flex-col gap-0"
            onClick={() => setPeopleList("seguidos")}
          >
            <span className="font-display text-lg font-bold">{followedArtists.length}</span>
            <span className="text-xs text-muted-foreground">Seguidos</span>
          </KButton>
          <KButton
            variant="ghost"
            className="h-auto flex-1 flex-col gap-0"
            onClick={() => setPeopleList("seguidores")}
          >
            <span className="font-display text-lg font-bold">{krona.followers.length}</span>
            <span className="text-xs text-muted-foreground">Seguidores</span>
          </KButton>
        </div>
        <PeopleSheet
          open={peopleList !== null}
          onClose={() => setPeopleList(null)}
          title={peopleList === "seguidos" ? "Seguidos" : "Seguidores"}
          people={peopleList === "seguidos" ? followedArtists : krona.followers}
        />
        <h2 className="mt-6 font-display text-sm font-bold">Logros</h2>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          {achievements.map((a) => {
            const Icon = achievementIcons[a.icon as keyof typeof achievementIcons];
            return (
              <button
                type="button"
                key={a.id}
                onClick={() => setAchId(a.id)}
                className="pressable flex w-20 shrink-0 flex-col items-center gap-1.5 text-center"
              >
                <span
                  className={cn(
                    "flex size-14 items-center justify-center rounded-2xl border border-border",
                    toneSoft[a.tone],
                  )}
                >
                  <Icon className="size-6" />
                </span>
                <span className="text-[10px] leading-tight font-semibold">{a.label}</span>
              </button>
            );
          })}
        </div>

        <Sheet open={!!ach} onClose={() => setAchId(null)} title="Logro">
          {ach && (
            <div className="flex flex-col items-center gap-3 pb-2 pt-2 text-center">
              <span
                className={cn(
                  "flex size-24 items-center justify-center rounded-3xl border border-border",
                  toneSoft[ach.tone],
                )}
              >
                {(() => {
                  const I = achievementIcons[ach.icon];
                  return <I className="size-11" />;
                })()}
              </span>
              <p className="font-display text-xl font-bold">{ach.label}</p>
              <p className="text-sm text-muted-foreground">{ach.desc}</p>
              {ach.detail && <div className="w-full space-y-2 text-left">{ach.detail}</div>}
            </div>
          )}
        </Sheet>

                <div className="mt-6 grid grid-cols-2 gap-2 md:max-w-md" role="tablist" aria-label="Contenido del perfil"><KButton role="tab" aria-selected={profileTab === "temas"} variant={profileTab === "temas" ? "primary" : "soft"} onClick={() => setProfileTab("temas")}>Mis temas</KButton><KButton role="tab" aria-selected={profileTab === "estudio"} variant={profileTab === "estudio" ? "primary" : "soft"} onClick={() => setProfileTab("estudio")}>Biblioteca</KButton></div>
        {profileTab === "estudio" ? <div className="mt-4" role="tabpanel" aria-label="Biblioteca"><StudioLibrary onOpen={(song) => { queueLibraryItem(krona.user?.uid ?? "test", song.id); void navigate({ to: "/estudio" }); }} /></div> : <>
       <div className="mt-6 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold">Mis temas</h2>
          <span className="text-xs text-muted-foreground">{mySongs.length} temas</span>
        </div>
        <ul className="mt-3 space-y-2 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 xl:grid-cols-3">
          {mySongs.map((s) => {
            const active = player.songId === s.id;
            return (
              <li
                key={s.id}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border bg-card p-2.5",
                  active ? "border-primary/60" : "border-border",
                )}
              >
                <button
                  type="button"
                  onClick={() => player.play(s.id, "snippet")}
                  className="pressable relative size-14 shrink-0 overflow-hidden rounded-xl"
                  aria-label={
                    active && player.playing ? `Pausar ${s.title}` : `Reproducir ${s.title}`
                  }
                >
                  <img src={s.cover} alt="" className="size-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-scrim/40">
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      {active && player.playing ? (
                        <Pause className="size-3.5 fill-current" />
                      ) : (
                        <Play className="ml-0.5 size-3.5 fill-current" />
                      )}
                    </span>
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-bold">
                    {active && player.playing && <EqBars />}
                    <span className="truncate">{s.title}</span>
                  </p>
                  <TrackCredits song={s} />
                  <div className="mt-1 flex items-center gap-2">
                    <GenreChip genre={s.genre} />
                    <span className="truncate text-[11px] text-muted-foreground">
                      {formatCount(s.plays)} · {publishedAgo(s.createdAt, Date.now())}
                    </span>
                  </div>
                </div>
                {s.artistId === ME_ID && (s.boosted ? (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1.5 text-[11px] font-bold text-primary">
                    <Rocket className="size-3" /> Impulsado
                  </span>
                ) : (
                  <KButton
                    size="sm"
                    variant="outline"
                    className="shrink-0 px-2.5"
                    onClick={() => setPromoteId(s.id)}
                  >
                    <Coin className="size-3.5 text-[7px]" /> Promocionar
                  </KButton>
                ))}
                {s.artistId === ME_ID && <KButton
                  size="iconSm"
                  variant="soft"
                  className="shrink-0"
                  aria-label={`Borrar ${s.title}`}
                  onClick={() => setDeleteId(s.id)}
                >
                  <Trash2 className="size-4" />
                </KButton>}
              </li>
            );
          })}
        </ul>
        </>}
      </div>

      <Sheet
        open={!!deleteSong}
        onClose={() => setDeleteId(null)}
        title="Borrar tema"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <KButton variant="outline" size="lg" onClick={() => setDeleteId(null)}>
              Cancelar
            </KButton>
            <KButton
              size="lg"
              variant="danger"
              disabled={deleting}
              onClick={async () => {
                if (!deleteSong) return;
                setDeleting(true);
                if (player.songId === deleteSong.id) player.close();
                const ok = await removeSong(deleteSong.id);
                setDeleting(false);
                if (ok) setDeleteId(null);
              }}
            >
              <Trash2 className="size-4" /> Borrar
            </KButton>
          </div>
        }
      >
        {deleteSong && (
          <div className="flex items-center gap-3 pt-1">
            <img src={deleteSong.cover} alt="" className="size-12 rounded-xl object-cover" />
            <div className="min-w-0">
              <p className="truncate font-bold">{deleteSong.title}</p>
              <p className="text-xs text-muted-foreground">
                {deleteSong.cloud
                  ? "Se borrará de la nube y de tu perfil."
                  : "Se quitará de tu perfil."}
              </p>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet
        open={!!promoteSong}
        onClose={() => setPromoteId(null)}
        title="Promocionar con Krones"
        footer={
          <KButton
            size="lg"
            className="w-full"
            disabled={krones < pack}
            onClick={() => {
              if (promoteSong && boostSong(promoteSong.id, pack)) setPromoteId(null);
            }}
          >
            <Rocket className="size-4" /> Impulsar por {pack} Krones
          </KButton>
        }
      >
        {promoteSong && (
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-3 rounded-2xl bg-elevated p-3">
              <img src={promoteSong.cover} alt="" className="size-12 rounded-xl object-cover" />
              <div className="min-w-0">
                <p className="truncate font-bold">{promoteSong.title}</p>
                <p className="text-xs text-muted-foreground">Saldo: {krones} Krones</p>
              </div>
            </div>
            <div className="space-y-2">
              {PROMO_PACKS.map((p) => (
                <button
                  key={p.cost}
                  type="button"
                  onClick={() => setPack(p.cost)}
                  disabled={krones < p.cost}
                  className={cn(
                    "pressable flex w-full items-center justify-between rounded-2xl border p-4 text-left disabled:opacity-40",
                    pack === p.cost ? "border-primary bg-primary/10" : "border-border bg-card",
                  )}
                >
                  <span>
                    <span className="block font-display text-sm font-bold">{p.label}</span>
                    <span className="block text-xs text-muted-foreground">{p.reach}</span>
                  </span>
                  <span className="flex items-center gap-1 font-display text-sm font-black text-primary">
                    <Coin /> {p.cost}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, updateProfile, toast, setVerifiedOpen, artist, uploadImage, user, signOut } =
    useKrona();
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Profile>(profile);
  const [lastOpen, setLastOpen] = useState(open);
  const [micOpen, setMicOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setDraft(profile);
  }

  const setLink = (k: keyof Profile["links"], v: string) =>
    setDraft((d) => ({ ...d, links: { ...d.links, [k]: v } }));
  const setPref = (k: keyof Profile["prefs"], v: boolean) =>
    setDraft((d) => ({ ...d, prefs: { ...d.prefs, [k]: v } }));

  const prefs: { key: keyof Profile["prefs"]; label: string; hint: string }[] = [
    {
      key: "duelNotifications",
      label: "Avisos de duelos",
      hint: "Cuando tus temas entren a un duelo",
    },
    {
      key: "showInRankings",
      label: "Aparecer en rankings",
      hint: "Mostrar tu perfil en Top Artistas",
    },
    { key: "autoplay", label: "Autoreproducir snippets", hint: "Al deslizar por el feed" },
    { key: "demoAudio", label: "Sonido de demostración", hint: "Ritmo generado al reproducir" },
  ];

  return (
    <>
    <Sheet
      open={open}
      onClose={onClose}
      title="Editar perfil"
      tall
      footer={
        <KButton
          size="lg"
          className="w-full"
          disabled={!draft.name.trim()}
          onClick={() => {
            updateProfile({ ...draft, name: draft.name.trim() });
            toast("Perfil actualizado");
            onClose();
          }}
        >
          Guardar cambios
        </KButton>
      }
    >
      <div className="space-y-6 pt-1">
        <ApkDownloadLink />
        <BlockedUsers />
        <section className="space-y-3">
          <h3 className="font-display text-xs font-bold text-primary">Estudio</h3>
          <button
            type="button"
            onClick={() => setMicOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl border border-border bg-elevated p-3 text-left"
          >
            <Mic className="size-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block text-sm font-bold">Configuración de micrófono estudio</span>
              <span className="block text-xs text-muted-foreground">
                Elige con qué micrófono graba este teléfono y la ganancia de entrada
              </span>
            </span>
          </button>
        </section>
        <section className="space-y-3">
          <h3 className="font-display text-xs font-bold text-primary">Foto y banner</h3>
          <div className="relative overflow-hidden rounded-2xl border border-border">
            {draft.banner ? (
              <img
                src={draft.banner}
                alt="Vista previa del banner"
                className="h-24 w-full object-cover"
              />
            ) : (
              <div className="h-24 w-full bg-elevated" />
            )}
            <input
              ref={bannerInput}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Banner desde el dispositivo"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setDraft((d) => ({ ...d, banner: URL.createObjectURL(f) }));
                void uploadImage(f).then((url) => setDraft((d) => ({ ...d, banner: url })));
              }}
            />
            <KButton
              variant="glass"
              size="sm"
              className="absolute top-2 right-2"
              onClick={() => bannerInput.current?.click()}
            >
              <Camera className="size-4" /> Cambiar banner
            </KButton>
          </div>
          <div className="flex items-center gap-3">
            <KAvatar
              artist={{
                ...artist(ME_ID),
                name: draft.name || "?",
                avatar: draft.avatar ?? artist(ME_ID).avatar,
              }}
              size={56}
            />
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Foto de perfil desde el dispositivo"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setDraft((d) => ({ ...d, avatar: URL.createObjectURL(f) }));
                void uploadImage(f).then((url) => setDraft((d) => ({ ...d, avatar: url })));
              }}
            />
            <KButton variant="outline" size="sm" onClick={() => avatarInput.current?.click()}>
              <Camera className="size-4" /> Cambiar foto de perfil
            </KButton>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-xs font-bold text-primary">Plan</h3>
          <VerifiedPromo onOpen={() => setVerifiedOpen(true)} />
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-xs font-bold text-primary">Datos del artista</h3>
          <div>
            <FieldLabel>Nombre artístico</FieldLabel>
            <input
              className={inputClass}
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel>Usuario (@handle)</FieldLabel>
            <input
              className={inputClass}
              value={draft.handle}
              onChange={(e) => setDraft((d) => ({ ...d, handle: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel>Ciudad</FieldLabel>
            <input
              className={inputClass}
              value={draft.city}
              onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel>Biografía</FieldLabel>
            <textarea
              rows={3}
              className={cn(inputClass, "resize-none")}
              value={draft.bio}
              onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
            />
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-xs font-bold text-primary">Enlaces</h3>
          <div>
            <FieldLabel>BandLab</FieldLabel>
            <input
              className={inputClass}
              placeholder="https://www.bandlab.com/tuusuario"
              inputMode="url"
              value={draft.links.bandlab}
              onChange={(e) => setLink("bandlab", e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Spotify</FieldLabel>
            <input
              className={inputClass}
              placeholder="https://open.spotify.com/artist/…"
              inputMode="url"
              value={draft.links.spotify}
              onChange={(e) => setLink("spotify", e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>Instagram</FieldLabel>
            <input
              className={inputClass}
              placeholder="https://www.instagram.com/tuusuario"
              inputMode="url"
              value={draft.links.instagram}
              onChange={(e) => setLink("instagram", e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>TikTok</FieldLabel>
            <input
              className={inputClass}
              placeholder="https://www.tiktok.com/@tuusuario"
              value={draft.links.tiktok ?? ""}
              onChange={(e) => setLink("tiktok", e.target.value)}
            />
          </div>
          <div>
            <FieldLabel>YouTube</FieldLabel>
            <input
              className={inputClass}
              placeholder="https://www.youtube.com/@tucanal"
              value={draft.links.youtube ?? ""}
              onChange={(e) => setLink("youtube", e.target.value)}
            />
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="font-display text-xs font-bold text-primary">Legal</h3>
          <a href="/terminos" className="flex items-center justify-between rounded-xl border border-border bg-card p-3 text-xs font-bold">
            Términos y condiciones <ExternalLink className="size-4 text-muted-foreground" />
          </a>
          <a href="/privacidad" className="flex items-center justify-between rounded-xl border border-border bg-card p-3 text-xs font-bold">
            Política de privacidad <ExternalLink className="size-4 text-muted-foreground" />
          </a>
        </section>

        <section className="space-y-3">
          <h3 className="font-display text-xs font-bold text-primary">Preferencias</h3>
          <div className="space-y-2">
            {prefs.map((p) => (
              <label
                key={p.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
              >
                <div>
                  <p className="text-xs font-bold">{p.label}</p>
                  <p className="text-[11px] text-muted-foreground">{p.hint}</p>
                </div>
                <Switch
                  checked={Boolean(draft.prefs[p.key])}
                  onCheckedChange={(v) => setPref(p.key, v)}
                />
              </label>
            ))}
          </div>
        </section>

        <AccountDeletion />
        {user && (
          <KButton
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => {
              onClose();
              void signOut();
            }}
          >
            Cerrar sesión ({user.email})
          </KButton>
        )}
      </div>
    </Sheet>
    <StudioMicSetup open={micOpen} onClose={() => setMicOpen(false)} />
    </>
  );
}

function SongLine({ cover, title, sub }: { cover: string; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5">
      {cover && <img src={cover} alt="" className="size-10 rounded-xl object-cover" />}
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{sub}</p>
      </div>
    </div>
  );
}
