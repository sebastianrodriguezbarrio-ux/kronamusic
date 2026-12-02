import { createFileRoute } from "@tanstack/react-router";
import { Check, Disc3, Lock, Mic2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { KButton, ScreenTitle, Sheet } from "@/components/krona/ui";
import { ME_ID } from "@/lib/krona/data";
import { loadLigaEntry, saveLigaEntry } from "@/lib/krona/liga";
import { LIGA_ENTRY_COST, LIGA_SEASON_DAYS, ligaEntryError, ligaSeason, ligaSongError, type LigaEntry, type LigaSection } from "@/lib/krona/rules";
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
  const { user, songs, krones, spend, toast, requireNetwork } = useKrona();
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
  const mine = useMemo(() => songs.filter((s) => s.artistId === (uid ?? ME_ID)), [songs, uid]);
  const eligible = active ? mine.filter((s) => !ligaSongError(active, s, now || Date.now())) : [];
  const entered = active?.songId ? songs.find((s) => s.id === active.songId) : undefined;

  const enter = async (section: LigaSection) => {
    if (!requireNetwork() || busy) return;
    const err = ligaEntryError(active, section, krones, Date.now());
    if (err) { toast(err, "error"); return; }
    setBusy(true);
    const next: LigaEntry = { season: season.index, section, enteredAt: Date.now() };
    try {
      if (!spend(LIGA_ENTRY_COST, "Entrada a la Liga")) return;
      await saveLigaEntry(uid, next);
      setEntry(next);
      setConfirm(null);
      toast("¡Estás dentro! Sube un tema nuevo para competir", "success");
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
      await saveLigaEntry(uid, next);
      setEntry(next);
      toast("Tema inscrito en la Liga", "success");
    } catch {
      toast("No se pudo inscribir el tema", "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmSection = SECTIONS.find((s) => s.id === confirm);

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 pb-8 pt-1">
      <ScreenTitle>Liga</ScreenTitle>
      <div className="mt-4 rounded-2xl border border-primary/40 bg-card p-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Temporada de {LIGA_SEASON_DAYS} días</p>
        <p className="mt-1 font-display text-lg font-bold">Quedan {daysLeft} días</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Entrada: {LIGA_ENTRY_COST.toLocaleString("es")} KRONES. Eliges una sola sección y queda bloqueada hasta el final. Solo compite un tema nuevo publicado después de entrar.
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {SECTIONS.map((s) => {
          const isMine = active?.section === s.id;
          const locked = !!active && !isMine;
          return (
            <button
              key={s.id}
              type="button"
              disabled={!loaded || locked}
              onClick={() => (isMine ? undefined : setConfirm(s.id))}
              className="pressable grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border border-border bg-card p-5 text-left disabled:opacity-50"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <s.icon className="size-6" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-lg font-bold">{s.label}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {isMine ? "Tu sección esta temporada" : locked ? "Bloqueada hasta fin de temporada" : `Entrar por ${LIGA_ENTRY_COST.toLocaleString("es")} KRONES`}
                </span>
              </span>
              {locked ? <Lock className="size-5 shrink-0 text-muted-foreground" /> : isMine ? <Check className="size-5 shrink-0 text-primary" /> : null}
            </button>
          );
        })}
      </div>

      {active && (
        <div className="mt-6">
          <h2 className="font-display text-base font-bold">Tu tema en competencia</h2>
          {entered ? (
            <p className="mt-2 rounded-2xl border border-primary/40 bg-card p-4 text-sm font-bold">{entered.title}</p>
          ) : eligible.length ? (
            <div className="mt-2 flex flex-col gap-2">
              {eligible.map((song) => (
                <div key={song.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-3">
                  <span className="min-w-0 truncate text-sm font-bold">{song.title}</span>
                  <KButton size="sm" disabled={busy} onClick={() => void submit(song.id)}>Inscribir</KButton>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
              Publica un tema nuevo desde el botón de subir y vuelve aquí para inscribirlo. Los temas que ya estaban publicados no cuentan.
            </p>
          )}
        </div>
      )}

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
          Pagas {LIGA_ENTRY_COST.toLocaleString("es")} KRONES y no podrás cambiar de sección hasta que termine la temporada.
        </p>
      </Sheet>
    </div>
  );
}
