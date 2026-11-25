import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MessageCircle, Plus, Search, Trophy, Users, X } from "lucide-react";
import { useState } from "react";

import {
  CLAN_BADGES,
  ClanBadge,
  FieldLabel,
  FilterChips,
  GenreChip,
  inputClass,
  KAvatar,
  KButton,
  ScreenTitle,
  Segmented,
  Sheet,
  toneSoft,
} from "@/components/krona/ui";
import { AchievementRow } from "@/components/krona/achievements";
import { ACHIEVEMENTS, formatCount, ME_ID, type Artist, type Clan, type CollabType, type Tone } from "@/lib/krona/data";
import { CLAN_MAX_MEMBERS, GENRES, type Genre } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/comunidad")({
  head: () => ({
    meta: [
      { title: "Comunidad · KRONA" },
      {
        name: "description",
        content: "Clanes competitivos de hasta 8 artistas y colaboraciones: feats, beats y mezcla.",
      },
      { property: "og:title", content: "Comunidad · KRONA" },
      {
        property: "og:description",
        content: "Únete a un clan o encuentra tu próximo feat en KRONA.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Comunidad,
});

function Comunidad() {
  const { communityTab, setCommunityTab } = useKrona();
  const [searching, setSearching] = useState(false);
  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pb-6">
      <div className="flex items-center justify-between">
        <ScreenTitle>Comunidad</ScreenTitle>
        <button
          type="button"
          aria-label="Buscar usuarios"
          onClick={() => setSearching(true)}
          className="pressable mt-2 flex size-10 items-center justify-center rounded-full bg-card"
        >
          <Search className="size-5" />
        </button>
      </div>
      <UserSearchSheet open={searching} onClose={() => setSearching(false)} />
      <Segmented
        className="mt-4"
        value={communityTab}
        onChange={setCommunityTab}
        options={[
          { value: "clanes", label: "Clanes" },
          { value: "colaboraciones", label: "Colaboraciones" },
        ]}
      />
      <div key={communityTab} className="animate-screen mt-4">
        {communityTab === "clanes" ? <Clanes /> : <Colaboraciones />}
      </div>
    </div>
  );
}

function UserSearchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { artists } = useKrona();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Artist | null>(null);
  const term = q.trim().toLowerCase().replace(/^@/, "");
  const results = term
    ? artists.filter(
        (a) => a.name.toLowerCase().includes(term) || a.handle.toLowerCase().includes(term),
      )
    : artists;
  return (
    <>
      <Sheet open={open && !picked} onClose={onClose} title="Buscar usuarios">
        <div className="space-y-3 pt-1">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              className={cn(inputClass, "pl-9")}
              placeholder="Nombre o @usuario"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && (
              <button
                type="button"
                aria-label="Borrar"
                onClick={() => setQ("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {results.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No encontramos a “{q}”.
            </p>
          ) : (
            <ul className="space-y-1">
              {results.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(a)}
                    className="pressable flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-elevated"
                  >
                    <KAvatar artist={a} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{a.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{a.handle} · {a.role}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
      <ArtistProfileSheet artist={picked} onClose={() => setPicked(null)} />
    </>
  );
}

function ArtistProfileSheet({ artist: a, onClose }: { artist: Artist | null; onClose: () => void }) {
  const { songs, clans, openDirectChat } = useKrona();
  const navigate = useNavigate();
  if (!a) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const theirSongs = songs.filter((s) => s.artistId === a.id);
  const plays = theirSongs.reduce((n, s) => n + s.plays, 0);
  const clan = clans.find((c) => c.id === a.clanId);
  const earned = ACHIEVEMENTS.filter((x) => {
    if (x.id === "a3") return theirSongs.length > 0;
    if (x.id === "a4") return !!clan;
    if (x.id === "a6") return plays >= 100_000;
    if (x.id === "a2") return a.votes >= 500;
    return a.trend > 0 && x.id === "a5";
  });
  return (
    <Sheet open onClose={onClose} title="Perfil">
      <div className="space-y-4 pt-1">
        <div className="flex items-center gap-3">
          <KAvatar artist={a} size={64} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg font-bold">{a.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              @{a.handle} · {a.role} · {a.city}
            </p>
            <div className="mt-1">
              <GenreChip genre={a.genre} />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { v: String(theirSongs.length), l: "temas" },
            { v: formatCount(plays), l: "reproducciones" },
            { v: formatCount(a.votes), l: "votos" },
          ].map((s) => (
            <div key={s.l} className="rounded-xl bg-elevated py-2">
              <p className="font-display text-sm font-bold">{s.v}</p>
              <p className="text-[10px] text-muted-foreground">{s.l}</p>
            </div>
          ))}
        </div>
        {clan && (
          <div className="flex items-center gap-2 rounded-2xl bg-elevated p-2">
            <ClanBadge badge={clan.badge} tone={clan.tone} size={32} />
            <p className="text-sm font-bold">{clan.name}</p>
          </div>
        )}
        <div>
          <h3 className="font-display text-sm font-bold">Logros</h3>
          {earned.length ? (
            <AchievementRow items={earned} />
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Aún no tiene logros.</p>
          )}
        </div>
        {theirSongs.length > 0 && (
          <div>
            <h3 className="font-display text-sm font-bold">Temas</h3>
            <ul className="mt-2 space-y-1">
              {theirSongs.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-xl bg-elevated p-2">
                  <img src={s.cover} alt="" className="size-10 rounded-lg object-cover" />
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold">{s.title}</p>
                  <span className="text-xs text-muted-foreground">{formatCount(s.plays)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {a.id !== ME_ID && (
          <KButton
            size="lg"
            className="w-full"
            onClick={() => {
              const id = openDirectChat(a.id, "¡Hola! Vi tu perfil en KRONA.");
              onClose();
              void navigate({ to: "/mensajes/$chatId", params: { chatId: id } });
            }}
          >
            <MessageCircle className="size-4" /> Enviar mensaje
          </KButton>
        )}
      </div>
    </Sheet>
  );
}

const members = (c: Clan) => c.memberIds.length + c.extraMembers;

function Clanes() {
  const { clans, myClanId, joinClan, leaveClan, artist } = useKrona();
  const [confirm, setConfirm] = useState<Clan | null>(null);
  const [creating, setCreating] = useState(false);
  const sorted = [...clans].sort((a, b) => b.points - a.points);
  const mine = clans.find((c) => c.id === myClanId);

  return (
    <div className="space-y-4">
      {mine && (
        <div className="relative overflow-hidden rounded-3xl border border-primary/50 bg-card p-4">
          <div className="absolute -top-16 -right-16 size-40 rounded-full bg-primary/15 blur-3xl" />
          <p className="relative text-[10px] font-black uppercase tracking-widest text-primary">
            Tu clan
          </p>
          <div className="relative mt-2 flex items-center gap-3">
            <ClanBadge badge={mine.badge} tone={mine.tone} size={52} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-bold">{mine.name}</p>
              <p className="truncate text-xs text-muted-foreground">“{mine.motto}”</p>
            </div>
            <div className="text-right">
              <p className="font-display text-lg font-black text-primary">
                #{sorted.findIndex((c) => c.id === mine.id) + 1}
              </p>
              <p className="text-[10px] text-muted-foreground">ranking</p>
            </div>
          </div>
          <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { v: formatCount(mine.points), l: "puntos" },
              { v: `${members(mine)}/${CLAN_MAX_MEMBERS}`, l: "miembros" },
              { v: String(mine.weeklyWins), l: "duelos ganados" },
            ].map((s) => (
              <div key={s.l} className="rounded-xl bg-elevated py-2">
                <p className="font-display text-sm font-bold">{s.v}</p>
                <p className="text-[10px] text-muted-foreground">{s.l}</p>
              </div>
            ))}
          </div>
          <div className="relative mt-4 flex items-center justify-between">
            <div className="flex -space-x-2">
              {mine.memberIds.slice(0, 5).map((id) => (
                <KAvatar key={id} artist={artist(id)} size={30} className="ring-2 ring-card" />
              ))}
              {mine.extraMembers > 0 && (
                <span className="flex size-[30px] items-center justify-center rounded-full bg-elevated text-[10px] font-bold ring-2 ring-card">
                  +{mine.extraMembers}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <KButton size="sm" variant="ghost" onClick={leaveClan}>
                Salir
              </KButton>
              {mine.id === "lima" && (
                <Link
                  to="/mensajes/$chatId"
                  params={{ chatId: "clan-lima" }}
                  className="pressable inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground"
                >
                  <MessageCircle className="size-3.5" /> Chat del clan
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-sm font-bold">
          <Trophy className="size-4 text-primary" /> Liga de clanes
        </h2>
        <KButton size="sm" variant="outline" onClick={() => setCreating(true)}>
          <Plus className="size-3.5" /> Crear clan
        </KButton>
      </div>

      <ul className="space-y-2">
        {sorted.map((c, i) => {
          const count = members(c);
          const full = count >= CLAN_MAX_MEMBERS;
          const isMine = c.id === myClanId;
          return (
            <li
              key={c.id}
              className={cn(
                "rounded-2xl border bg-card p-3",
                isMine ? "border-primary/50" : "border-border",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="w-5 text-center font-display text-sm font-black text-muted-foreground">
                  {i + 1}
                </span>
                <ClanBadge badge={c.badge} tone={c.tone} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{c.name}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <GenreChip genre={c.focus} />
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatCount(c.points)} pts
                    </span>
                  </div>
                </div>
                {isMine ? (
                  <span className="rounded-full bg-primary/15 px-3 py-1.5 text-xs font-bold text-primary">
                    Tu clan
                  </span>
                ) : (
                  <KButton
                    size="sm"
                    variant={full ? "soft" : "primary"}
                    disabled={full}
                    onClick={() => (myClanId ? setConfirm(c) : joinClan(c.id))}
                  >
                    {full ? "Lleno" : "Unirse"}
                  </KButton>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2 pl-8">
                <Users className="size-3.5 text-muted-foreground" />
                <div className="flex h-1.5 flex-1 gap-0.5">
                  {Array.from({ length: CLAN_MAX_MEMBERS }).map((_, k) => (
                    <span
                      key={k}
                      className={cn(
                        "flex-1 rounded-full",
                        k < count ? "bg-primary" : "bg-foreground/10",
                      )}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-bold tabular-nums text-muted-foreground">
                  {count}/{CLAN_MAX_MEMBERS}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title="¿Cambiar de clan?">
        {confirm && (
          <div className="space-y-4 pt-1">
            <p className="text-sm text-muted-foreground">
              Dejarás <span className="font-bold text-foreground">{mine?.name}</span> y te unirás a{" "}
              <span className="font-bold text-foreground">{confirm.name}</span>. Tus puntos
              personales se mantienen.
            </p>
            <div className="flex gap-2">
              <KButton variant="soft" size="lg" className="flex-1" onClick={() => setConfirm(null)}>
                Cancelar
              </KButton>
              <KButton
                size="lg"
                className="flex-1"
                onClick={() => {
                  joinClan(confirm.id);
                  setConfirm(null);
                }}
              >
                Unirme
              </KButton>
            </div>
          </div>
        )}
      </Sheet>
      <CreateClanSheet open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

const TONES: Tone[] = ["lime", "hot", "gold", "sky", "violet"];

function CreateClanSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { createClan } = useKrona();
  const [name, setName] = useState("");
  const [motto, setMotto] = useState("");
  const [badge, setBadge] = useState<Clan["badge"]>("zap");
  const [tone, setTone] = useState<Tone>("lime");
  const [focus, setFocus] = useState<Genre>("Trap");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Crear clan"
      footer={
        <KButton
          size="lg"
          className="w-full"
          disabled={!name.trim()}
          onClick={() => {
            createClan({
              name: name.trim(),
              motto: motto.trim() || "Nuevos en la arena",
              badge,
              tone,
              focus,
            });
            setName("");
            setMotto("");
            onClose();
          }}
        >
          Fundar clan
        </KButton>
      }
    >
      <div className="space-y-5 pt-1">
        <div className="flex items-center gap-3 rounded-2xl bg-elevated p-3">
          <ClanBadge badge={badge} tone={tone} size={52} />
          <div className="min-w-0">
            <p className="truncate font-display font-bold">{name || "Nombre del clan"}</p>
            <p className="text-xs text-muted-foreground">
              Máx. {CLAN_MAX_MEMBERS} miembros · {focus}
            </p>
          </div>
        </div>
        <label className="block">
          <FieldLabel required>Nombre</FieldLabel>
          <input
            className={inputClass}
            maxLength={24}
            placeholder="Ej. Asfalto Verde"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="block">
          <FieldLabel>Lema</FieldLabel>
          <input
            className={inputClass}
            maxLength={40}
            placeholder="Ej. Del barrio al mundo"
            value={motto}
            onChange={(e) => setMotto(e.target.value)}
          />
        </label>
        <div>
          <FieldLabel>Insignia</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {CLAN_BADGES.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBadge(b)}
                className={cn("pressable rounded-2xl", badge === b && "ring-2 ring-primary")}
                aria-label={b}
              >
                <ClanBadge badge={b} tone={tone} size={40} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Color</FieldLabel>
          <div className="flex gap-2">
            {TONES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTone(t)}
                aria-label={t}
                className={cn(
                  "pressable size-9 rounded-full",
                  toneSoft[t],
                  tone === t && "ring-2 ring-foreground",
                )}
              >
                <span className="block size-full rounded-full bg-current opacity-60" />
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Género principal</FieldLabel>
          <FilterChips options={GENRES} value={focus} onChange={setFocus} />
        </div>
      </div>
    </Sheet>
  );
}

const COLLAB_FILTERS = [
  "Todos",
  "Busco feat",
  "Busco beat",
  "Busco mezcla",
  "Ofrezco beats",
] as const;
type CollabFilter = (typeof COLLAB_FILTERS)[number];
const COLLAB_TYPES: CollabType[] = ["Busco feat", "Busco beat", "Busco mezcla", "Ofrezco beats"];

function Colaboraciones() {
  const { collabs, artist, openDirectChat, addCollab } = useKrona();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<CollabFilter>("Todos");
  const [posting, setPosting] = useState(false);
  const [type, setType] = useState<CollabType>("Busco feat");
  const [genre, setGenre] = useState<Genre>("Trap");
  const [text, setText] = useState("");
  const list = collabs.filter((c) => filter === "Todos" || c.type === filter);

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setPosting(true)}
        className="pressable flex w-full items-center gap-3 rounded-2xl border border-dashed border-primary/50 bg-primary/5 p-3 text-left"
      >
        <KAvatar artist={artist(ME_ID)} size={36} />
        <span className="flex-1 text-sm text-muted-foreground">¿Buscas feat, beat o mezcla?</span>
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Plus className="size-4" strokeWidth={3} />
        </span>
      </button>

      <FilterChips options={COLLAB_FILTERS} value={filter} onChange={setFilter} />

      <ul className="space-y-3">
        {list.map((p) => {
          const a = artist(p.authorId);
          return (
            <li key={p.id} className="animate-fade rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-3">
                <KAvatar artist={a} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{a.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.role} · {a.city} · {p.time}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase",
                    p.type === "Ofrezco beats"
                      ? "bg-gold/15 text-gold"
                      : "bg-primary text-primary-foreground",
                  )}
                >
                  {p.type}
                </span>
                <GenreChip genre={p.genre} />
                {p.budget && (
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {p.budget}
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-foreground/90">{p.text}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MessageCircle className="size-3.5" /> {p.replies} respuestas
                </span>
                {p.authorId !== ME_ID && (
                  <KButton
                    size="sm"
                    onClick={() => {
                      const id = openDirectChat(a.id, `Hola! Vi tu post: "${p.type}". ¿Hablamos?`);
                      void navigate({ to: "/mensajes/$chatId", params: { chatId: id } });
                    }}
                  >
                    Responder
                  </KButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Sheet
        open={posting}
        onClose={() => setPosting(false)}
        title="Nueva colaboración"
        footer={
          <KButton
            size="lg"
            className="w-full"
            disabled={text.trim().length < 10}
            onClick={() => {
              addCollab({ type, genre, text: text.trim() });
              setText("");
              setPosting(false);
              setFilter("Todos");
            }}
          >
            Publicar
          </KButton>
        }
      >
        <div className="space-y-5 pt-1">
          <div>
            <FieldLabel>¿Qué buscas?</FieldLabel>
            <div className="grid grid-cols-2 gap-2">
              {COLLAB_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={cn(
                    "pressable h-11 rounded-xl border text-sm font-bold",
                    type === t
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <FieldLabel>Género</FieldLabel>
            <FilterChips options={GENRES} value={genre} onChange={setGenre} />
          </div>
          <label className="block">
            <FieldLabel required>Descripción</FieldLabel>
            <textarea
              className={cn(inputClass, "h-28 resize-none py-3")}
              placeholder="Cuenta qué necesitas: BPM, referencia, fecha…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        </div>
      </Sheet>
    </div>
  );
}
