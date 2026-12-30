import { createFileRoute } from "@tanstack/react-router";
import { Check, Crown, Disc3, Eye, Lock, Mic2, Trophy, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { KButton, ScreenTitle, Sheet } from "@/components/krona/ui";
import { ME_ID } from "@/lib/krona/data";
import { loadLigaEntry, saveLigaEntry } from "@/lib/krona/liga";
import { LIGA_ENTRY_COST, LIGA_WINNER_PRIZE, LIGA_SEASON_DAYS, LIGA_UPLOAD_FLAG, ligaChampions, ligaEntries, ligaEntryError, ligaStandings, ligaSeason, ligaSongError, type LigaEntry, type LigaSection } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";

export const Route = createFileRoute("/liga")({
  head: () => ({
    meta: [
      { title: "Liga · KRONA" },
      { name: "description", content: "Liga de KRONA: temporadas de 31 días en Single, Álbum y Featuring." },
      { property: "og:title", content: "Liga · KRONA" },
      { property: "og:description", content: "Liga de KRONA: temporadas de 31 días en Single, Álbum y Featuring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Liga,
});

const SECTIONS = [
  { id: "single", label: "Single", icon: Mic2 },
  { id: "album", label: "Álbum", icon: Disc3 },
  { id: "featuring", label: "Featuring", icon: Users },
] as const satisfies readonly { id: LigaSection; label: string; icon: typeof Mic2 }[];

function Liga() {
  const { user, songs, artists, krones, spend, toast, requireNetwork, arenaMessages, sendArena, setStudioOpen } = useKrona();
  const uid = user?.uid ?? null;
  const [entry, setEntry] = useState<LigaEntry | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [confirm, setConfirm] = useState<LigaSection | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let alive = true;
    setNow(Date.now());
    setLoaded(false);
    void loadLigaEntry(uid)
      .then((e) => { if (alive) setEntry(e); })
      .catch(() => { if (alive) toast("No se pudo cargar tu Liga", "error"); })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [uid, toast]);

  const season = ligaSeason(now || Date.now());
  const active = entry && entry.season === season.index ? entry : null;
  const daysLeft = Math.max(0, Math.ceil((season.end - (now || Date.now())) / 86_400_000));
  const mine = useMemo(() => songs.filter((s) => s.artistId === ME_ID || (uid !== null && s.artistId === uid)), [songs, uid]);
  const eligible = active ? mine.filter((s) => !ligaSongError(active, s, now || Date.now())) : [];
  const [view, setView] = useState<LigaSection>("single");
  const [pastSeason, setPastSeason] = useState<number | null>(null);
  const board = useMemo(() => ligaEntries(arenaMessages), [arenaMessages]);
  const likesOf = useMemo(() => {
    const m = new Map(songs.map((s) => [s.id, s.likes]));
    return (id: string) => m.get(id) ?? 0;
  }, [songs]);
  const songOf = (id: string) => songs.find((s) => s.id === id);
  const uid_ = uid ?? ME_ID;
  const nameOf = (uid: string) => (uid === uid_ ? "Tú" : artists.find((a) => a.id === uid)?.name ?? "Artista");
  const standings = ligaStandings(board, likesOf, season.index, view);
  const champions = ligaChampions(board, likesOf);
  const monthBest = champions.filter((c) => c.season === season.index);
  const history = champions.filter((c) => c.season < season.index);
  const pastSeasons = [...new Set(history.map((c) => c.season))];
  const shownPast = pastSeason ?? pastSeasons[0] ?? null;
  const activeSection = active?.section;
  useEffect(() => { if (activeSection) setView(activeSection); }, [activeSection]);
  const selectedSection = SECTIONS.find((s) => s.id === view)!;
  const selectedIsMine = active?.section === view;
  const entered = active?.songId ? songs.find((s) => s.id === active.songId) : undefined;
  const ownPosition = active?.songId ? standings.findIndex((e) => e.uid === uid_ && e.songId === active.songId) : -1;

  const enter = async (section: LigaSection) => {
    if (!requireNetwork() || busy) return;
    const err = ligaEntryError(active, section, krones, Date.now());
    if (err) { toast(err, "error"); return; }
    setBusy(true);
    const next: LigaEntry = { season: season.index, section, enteredAt: Date.now() };
    try {
      if (!spend(LIGA_ENTRY_COST, "Entrada a la Liga", `liga:${season.index}:${uid}`)) return;
      await saveLigaEntry(uid, next);
      setEntry(next);
      setConfirm(null);
      toast("¡Estás dentro! Sube ahora tu tema nuevo", "success");
      try { sessionStorage.setItem(LIGA_UPLOAD_FLAG, "1"); } catch { /* none */ }
      setStudioOpen(true);
    } catch {
      toast("No se pudo guardar tu inscripción", "error");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (songId: string) => {
    if (!requireNetwork() || !active || busy) return;
    const err = ligaSongError(active, songs.find((s) => s.id === songId), Date.now());
    if (err) { toast(err, "error"); return; }
    setBusy(true);
    const next = { ...active, songId };
    try {
      if (!(await sendArena({ action: "liga-entry", songId, season: active.season, section: active.section }))) throw new Error("not saved");
      await saveLigaEntry(uid, next);
      setEntry(next);
    } catch {
      toast("No se pudo inscribir el tema", "error");
    } finally {
      setBusy(false);
    }
  };

  // The first new song after paying is the Liga song; also republish an entry saved before public boards existed.
  const autoTried = useRef("");
  useEffect(() => {
    if (!loaded || !active || busy) return;
    const publicMine = board.some((e) => e.season === active.season && e.uid === (uid ?? ""));
    const target = active.songId ? (publicMine ? null : active.songId) : eligible.slice().sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))[0]?.id;
    if (!target || autoTried.current === `${active.season}:${target}`) return;
    autoTried.current = `${active.season}:${target}`;
    if (active.songId) void sendArena({ action: "liga-entry", songId: target, season: active.season, section: active.section });
    else void submit(target);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmSection = SECTIONS.find((s) => s.id === confirm);

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 pb-8 pt-1 md:px-6 xl:mx-auto xl:w-full xl:max-w-6xl">
      <ScreenTitle>Liga</ScreenTitle>
      <div className="mt-4 rounded-2xl border border-primary/40 bg-card p-4 md:p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Temporada de {LIGA_SEASON_DAYS} días</p>
        <p className="mt-1 font-display text-lg font-bold">Quedan {daysLeft} días</p>
        <p className="mt-1 text-xs text-muted-foreground md:max-w-3xl">
          Entrada: {LIGA_ENTRY_COST.toLocaleString("es")} KRONES. Eliges una sola sección y queda bloqueada hasta el final. Solo compite un tema nuevo publicado después de entrar. El ganador de cada sección recibe {LIGA_WINNER_PRIZE.toLocaleString("es")} KRONES.
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-3 md:grid md:grid-cols-3" role="group" aria-label="Secciones de La Liga">
        {SECTIONS.map((s) => {
          const isMine = active?.section === s.id;
          const spectator = !!active && !isMine;
          const selected = view === s.id;
          const count = board.filter((e) => e.season === season.index && e.section === s.id).length;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setView(s.id)}
              className={`pressable grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border bg-card p-5 text-left ${selected ? "border-primary/60" : "border-border"}`}
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <s.icon className="size-6" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-lg font-bold">{s.label}</span>
                <span className="block text-xs text-muted-foreground">
                  {isMine ? "Tu sección esta temporada" : spectator ? "Mira el Top como espectador" : "Mira los temas o entra a competir"} · {count} {count === 1 ? "tema" : "temas"}
                </span>
              </span>
              {spectator ? <Eye className="size-5 shrink-0 text-muted-foreground" /> : isMine ? <Check className="size-5 shrink-0 text-primary" /> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-base font-bold">Top de {selectedSection.label}</h2>
          <span className="text-xs text-muted-foreground">{standings.length} {standings.length === 1 ? "tema" : "temas"}</span>
        </div>

        {active ? selectedIsMine ? (
          <div className="mt-3 rounded-2xl border border-primary/40 bg-card p-4">
            <h3 className="font-display text-sm font-bold">Tu tema en competencia</h3>
            {entered ? (
              <p className="mt-2 text-sm">
                <span className="font-bold">{entered.title}</span>
                {ownPosition >= 0 && <span className="block text-xs text-primary">Puesto #{ownPosition + 1} en {selectedSection.label}</span>}
              </p>
            ) : active.songId ? (
              <p className="mt-2 text-xs text-muted-foreground">Tu tema inscrito se está sincronizando y aparecerá en este Top.</p>
            ) : eligible.length ? (
              <div className="mt-2 flex flex-col gap-2">
                {eligible.map((song) => (
                  <div key={song.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-background p-3">
                    <span className="min-w-0 truncate text-sm font-bold">{song.title}</span>
                    <KButton size="sm" disabled={busy} onClick={() => void submit(song.id)}>Inscribir</KButton>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-xs text-muted-foreground">Sube tu tema nuevo: quedará inscrito automáticamente y también saldrá en Para Ti y en tu perfil. Los temas ya publicados no cuentan.</p>
                <KButton size="sm" className="mt-3" onClick={() => { if (!requireNetwork()) return; try { sessionStorage.setItem(LIGA_UPLOAD_FLAG, "1"); } catch { /* none */ } setStudioOpen(true); }}>Subir tema nuevo</KButton>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3 flex items-start gap-2 rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
            <Eye className="mt-0.5 size-3.5 shrink-0" />
            Modo espectador: puedes ver este Top, pero tu tema solo compite en {SECTIONS.find((x) => x.id === active.section)?.label}.
          </p>
        ) : (
          <div className="mt-3 rounded-2xl border border-border bg-card p-4">
            <p className="flex items-start gap-2 text-xs text-muted-foreground"><Lock className="mt-0.5 size-3.5 shrink-0" /> Al entrar en {selectedSection.label}, esa será tu única sección hasta el final de la temporada.</p>
            <KButton size="sm" className="mt-3" disabled={!loaded || busy} onClick={() => setConfirm(view)}>
              Entrar por {LIGA_ENTRY_COST.toLocaleString("es")} KRONES
            </KButton>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-3" aria-live="polite">
          {standings.length ? standings.map((e, i) => (
            <div key={e.uid} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 ${e.uid === uid_ ? "border-primary/60" : "border-border"}`}>
              <span className="w-6 text-center font-display font-bold text-primary">{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{songOf(e.songId)?.title ?? "Tema"}</span>
                <span className="block truncate text-xs text-muted-foreground">{nameOf(e.uid)}</span>
              </span>
              <span className="shrink-0 text-xs font-bold">{e.likes} 💚</span>
            </div>
          )) : <p className="rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground md:col-span-full">Aún no hay temas compitiendo en {selectedSection.label}.</p>}
        </div>
      </div>

      <div className="mt-6">
        <h2 className="flex items-center gap-2 font-display text-base font-bold"><Crown className="size-4 text-primary" /> Lo mejor del mes</h2>
        <ChampionList items={monthBest} songOf={songOf} nameOf={nameOf} empty="Los líderes de cada sección aparecerán aquí." />
      </div>

      <div className="mt-6">
        <h2 className="flex items-center gap-2 font-display text-base font-bold"><Trophy className="size-4 text-primary" /> Salón de la Fama</h2>
        {pastSeasons.length > 0 && (
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {pastSeasons.map((n) => (
              <button key={n} type="button" onClick={() => setPastSeason(n)}
                className={`pressable shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold ${shownPast === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
                {seasonLabel(n)}
              </button>
            ))}
          </div>
        )}
        <ChampionList items={history.filter((c) => c.season === shownPast)} songOf={songOf} nameOf={nameOf} empty="Los campeones de cada temporada quedarán guardados aquí para siempre." />
      </div>

      <Sheet
        open={!!confirmSection}
        onClose={() => setConfirm(null)}
        title={confirmSection ? `Entrar a ${confirmSection.label}` : "Entrar"}
        footer={
          <KButton size="lg" className="w-full" disabled={busy || !confirmSection} onClick={() => confirmSection && void enter(confirmSection.id)}>
            Pagar y entrar
          </KButton>
        }
      >
        <p className="text-sm text-muted-foreground">
          Pagas {LIGA_ENTRY_COST.toLocaleString("es")} KRONES, se abre la subida de tu tema nuevo y no podrás cambiar de sección hasta que termine la temporada.
        </p>
      </Sheet>
    </div>
  );
}

function seasonLabel(index: number) {
  return new Date(ligaSeason(Date.UTC(2026, 0, 1) + index * LIGA_SEASON_DAYS * 86_400_000 + 1).start)
    .toLocaleDateString("es", { month: "short", year: "numeric", timeZone: "UTC" });
}

function ChampionList({ items, songOf, nameOf, empty }: {
  items: { section: LigaSection; songId: string; uid: string; likes: number }[];
  songOf: (id: string) => { title: string } | undefined;
  nameOf: (uid: string) => string;
  empty: string;
}) {
  if (!items.length) return <p className="mt-2 rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">{empty}</p>;
  return (
    <div className="mt-2 grid grid-cols-3 gap-2 md:gap-3">
      {items.map((c) => (
        <div key={c.section} className="min-w-0 rounded-2xl border border-primary/40 bg-card p-3 md:p-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary">{SECTIONS.find((s) => s.id === c.section)?.label}</p>
          <p className="mt-1 truncate text-sm font-bold">{songOf(c.songId)?.title ?? "Tema"}</p>
          <p className="truncate text-xs text-muted-foreground">{nameOf(c.uid)}</p>
          <p className="mt-1 text-xs font-bold">{c.likes} 💚</p>
        </div>
      ))}
    </div>
  );
}
