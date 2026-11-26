import { Pause, Play, Plus, Swords, Trophy, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";

import { duelResult, type LiveDuel } from "@/lib/krona/arena";
import { formatCount, ME_ID } from "@/lib/krona/data";
import { DUEL_VOTE_REWARD } from "@/lib/krona/rules";
import { useKrona, usePlayer } from "@/lib/krona/store";
import { Coin, FieldLabel, FilterChips, inputClass, KButton } from "../ui";
import { Waveform } from "../Waveform";

const VIEWS = ["En curso", "Retadores", "Invitaciones", "Resultados"] as const;

export function Duels() {
  const { songs, artists, user, arenaMessages, duels, sendArena, setStudioOpen, artist } =
    useKrona();
  const [view, setView] = useState<(typeof VIEWS)[number]>("En curso");
  const [songId, setSongId] = useState("");
  const [opponent, setOpponent] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const mine = songs.filter((s) => s.artistId === ME_ID);
  const selected = mine.some((s) => s.id === songId) ? songId : (mine[0]?.id ?? "");
  const directory = artists.filter((a) => a.id !== ME_ID && a.id !== user?.uid);
  const requests = arenaMessages.filter(
    (m) =>
      (m.arena?.action === "application" || m.arena?.action === "invitation") &&
      !duels.some((d) => d.id === m.id) &&
      songs.some((s) => s.id === m.arena?.songId),
  );
  const displayed = duels.filter((d) => (view === "Resultados" ? now >= d.endsAt : now < d.endsAt));
  async function submit(action: "application" | "invitation" | "accept", requestId?: string) {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const ok = await sendArena(
        { action, songId: selected, ...(requestId ? { requestId } : {}) },
        action === "invitation" ? opponent : "",
      );
      if (ok && action === "accept") setView("En curso");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="no-scrollbar h-full space-y-4 overflow-y-auto px-4 pb-6">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Swords className="size-5 text-primary" /> Duelos 1v1
        </h2>
        <span className="flex items-center gap-1 text-xs font-bold text-primary">
          <Coin /> +{DUEL_VOTE_REWARD}
        </span>
      </div>
      <div className="space-y-3 border-y border-border py-4">
        <label className="block">
          <FieldLabel>Tu tema</FieldLabel>
          <select
            aria-label="Tema para pelear"
            className={inputClass}
            value={selected}
            onChange={(e) => setSongId(e.target.value)}
          >
            {!mine.length && <option value="">No tienes temas publicados</option>}
            {mine.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        {!mine.length ? (
          <KButton variant="outline" className="w-full" onClick={() => setStudioOpen(true)}>
            <Plus className="size-4" /> Publicar tema
          </KButton>
        ) : (
          <>
            <KButton className="w-full" disabled={busy} onClick={() => void submit("application")}>
              <Swords className="size-4" /> Postularme para pelear
            </KButton>
            <label className="block">
              <FieldLabel>Invitar artista</FieldLabel>
              <select
                aria-label="Artista a invitar"
                className={inputClass}
                value={opponent}
                onChange={(e) => setOpponent(e.target.value)}
              >
                <option value="">Elegir artista</option>
                {directory.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} {a.handle}
                  </option>
                ))}
              </select>
            </label>
            <KButton
              variant="outline"
              className="w-full"
              disabled={busy || !opponent}
              onClick={() => void submit("invitation")}
            >
              <UserPlus className="size-4" /> Enviar invitación
            </KButton>
          </>
        )}
      </div>
      <FilterChips options={VIEWS} value={view} onChange={setView} />
      {view === "En curso" || view === "Resultados" ? (
        <>
          {!displayed.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {view === "Resultados"
                ? "Todavía no hay resultados"
                : "Todavía no hay duelos en curso"}
            </p>
          )}
          {displayed.map((d) => (
            <DuelCard key={d.id} duel={d} now={now} />
          ))}
        </>
      ) : (
        <>
          {requests
            .filter((m) =>
              view === "Retadores"
                ? m.arena?.action === "application"
                : m.arena?.action === "invitation" && (m.to === user?.uid || m.from === user?.uid),
            )
            .map((m) => {
              const s = songs.find((s) => s.id === m.arena?.songId);
              if (!s) return null;
              const isMine = m.from === user?.uid;
              return (
                <div key={m.id} className="space-y-3 rounded-lg border border-border bg-card p-3">
                  <div className="flex items-center gap-3">
                    <img src={s.cover} alt="" className="size-14 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{s.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {artist(isMine ? ME_ID : m.from).name}
                      </p>
                      <p className="text-xs text-primary">
                        {isMine
                          ? "Esperando rival"
                          : view === "Invitaciones"
                            ? "Te ha invitado a pelear"
                            : "Busca rival"}
                      </p>
                    </div>
                  </div>
                  {!isMine && (
                    <KButton
                      className="w-full"
                      disabled={busy || !selected}
                      onClick={() => void submit("accept", m.id)}
                    >
                      <Swords className="size-4" />{" "}
                      {view === "Invitaciones" ? "Aceptar invitación" : "Elegir como rival"}
                    </KButton>
                  )}
                </div>
              );
            })}
          {!requests.some((m) =>
            view === "Retadores"
              ? m.arena?.action === "application"
              : m.arena?.action === "invitation" && (m.to === user?.uid || m.from === user?.uid),
          ) && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {view === "Retadores"
                ? "No hay postulaciones pendientes"
                : "No tienes invitaciones pendientes"}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function DuelCard({ duel, now }: { duel: LiveDuel; now: number }) {
  const { user, song, artist, voteDuel } = useKrona();
  const player = usePlayer();
  const result = duelResult(duel, now);
  const voted = user ? duel.voters[user.uid] : undefined;
  const total = duel.votesA + duel.votesB;
  const remaining = Math.max(0, Math.ceil((duel.endsAt - now) / 1000));
  const resultSong = result === "a" || result === "b" ? song(duel[result]) : undefined;
  return (
    <section className="space-y-3 border-b border-border pb-5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-primary">
          {result === "pending"
            ? `${Math.floor(remaining / 3600)}h ${Math.floor((remaining % 3600) / 60)}m ${remaining % 60}s`
            : "Finalizado"}
        </span>
        <span className="text-muted-foreground">{formatCount(total)} votos</span>
      </div>
      {result !== "pending" && (
        <p className="flex items-center gap-2 font-bold text-primary">
          <Trophy className="size-4" />
          {result === "tie" ? "Empate" : `Ganador: ${resultSong?.title ?? "Tema"}`}
        </p>
      )}
      {(["a", "b"] as const).map((side) => {
        const s = song(duel[side]);
        if (!s) return null;
        const count = side === "a" ? duel.votesA : duel.votesB;
        const active = player.songId === s.id && player.mode === "snippet";
        return (
          <div key={side} className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-3">
              <KButton
                size="icon"
                variant="soft"
                aria-label={`Escuchar ${s.title}`}
                onClick={() => player.play(s.id, "snippet")}
              >
                {active && player.playing ? (
                  <Pause className="size-4" />
                ) : (
                  <Play className="size-4" />
                )}
              </KButton>
              <img src={s.cover} alt="" className="size-12 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{s.title}</p>
                <p className="truncate text-xs text-muted-foreground">{artist(s.artistId).name}</p>
              </div>
            </div>
            <Waveform
              seed={s.id}
              bars={32}
              active={active}
              progress={active ? player.position / (player.duration || 1) : 0}
              className="my-3 h-6"
            />
            {voted || result !== "pending" ? (
              <div className="flex justify-between text-sm">
                <span className="font-bold text-primary">
                  {total ? Math.round((count / total) * 100) : 0}% · {count} votos
                </span>
                <span className="text-muted-foreground">{voted === side ? "Tu voto" : ""}</span>
              </div>
            ) : (
              <KButton size="sm" className="w-full" onClick={() => voteDuel(duel.id, side)}>
                Votar por este <Coin /> +{DUEL_VOTE_REWARD}
              </KButton>
            )}
          </div>
        );
      })}
    </section>
  );
}
