import { createFileRoute } from "@tanstack/react-router";
import { Mic, Pause, Play, Square, Trash2, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { FilterChips, ScreenTitle } from "@/components/krona/ui";
import { GENRES, type Genre } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { autotune, encodeWav, NOTE_NAMES, type Scale } from "@/lib/studio/autotune";
import { deleteLocalSong, listLocalSongs, saveLocalSong, type LocalSong } from "@/lib/studio/localSongs";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/estudio")({
  head: () => ({
    meta: [
      { title: "Estudio de grabación · KRONA" },
      { name: "description", content: "Graba tu voz gratis con Auto-Tune y guarda tus temas en tu teléfono." },
      { property: "og:title", content: "Estudio de grabación · KRONA" },
      { property: "og:description", content: "Estudio gratis con Auto-Tune para artistas urbanos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Estudio,
});

const SCALES: { v: Scale; l: string }[] = [
  { v: "cromatica", l: "Cromática" },
  { v: "mayor", l: "Mayor" },
  { v: "menor", l: "Menor" },
];

function Estudio() {
  const { showAd } = useKrona();
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [raw, setRaw] = useState<AudioBuffer | null>(null);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [tuneOn, setTuneOn] = useState(true);
  const [strength, setStrength] = useState(1);
  const [key, setKey] = useState(0);
  const [scale, setScale] = useState<Scale>("menor");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState<Genre>("Trap");
  const [songs, setSongs] = useState<LocalSong[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number>(0);

  useEffect(() => { void listLocalSongs().then(setSongs).catch(() => {}); }, []);

  async function start() {
    setErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const ctx = new AudioContext();
        const buf = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer());
        void ctx.close();
        setRaw(buf);
      };
      r.start();
      rec.current = r;
      setSecs(0);
      setRecording(true);
      timer.current = window.setInterval(() => setSecs((s) => s + 1), 1000);
    } catch {
      setErr("Necesitamos permiso del micrófono para grabar.");
    }
  }
  function stop() {
    rec.current?.stop();
    window.clearInterval(timer.current);
    setRecording(false);
  }

  // Re-render the take whenever Auto-Tune settings change.
  useEffect(() => {
    if (!raw) return;
    setBusy(true);
    const id = window.setTimeout(() => {
      const data = raw.getChannelData(0);
      const out = tuneOn ? autotune(data, raw.sampleRate, { key, scale, strength }) : data;
      const blob = encodeWav(out, raw.sampleRate);
      setPreview((p) => { if (p) URL.revokeObjectURL(p.url); return { url: URL.createObjectURL(blob), blob }; });
      setBusy(false);
    }, 30);
    return () => window.clearTimeout(id);
  }, [raw, tuneOn, key, scale, strength]);

  async function save() {
    if (!preview || !title.trim()) return;
    const song: LocalSong = { id: crypto.randomUUID(), title: title.trim(), genre, createdAt: Date.now(), seconds: Math.round(raw?.duration ?? secs), blob: preview.blob };
    await saveLocalSong(song);
    setSongs((s) => [song, ...s]);
    setRaw(null); setPreview(null); setTitle("");
    showAd({ reason: "Tema guardado en tu teléfono", finishLabel: "Listo", seconds: 5 });
  }

  return (
    <div className="h-full overflow-y-auto px-4 pb-6">
      <ScreenTitle>Estudio de grabación</ScreenTitle>
      <p className="mt-1 text-xs text-muted-foreground">Gratis · se guarda solo en tu teléfono</p>

      <div className="mt-5 flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-6">
        <button
          type="button"
          onClick={recording ? stop : start}
          aria-label={recording ? "Parar" : "Grabar"}
          className={cn("pressable flex size-24 items-center justify-center rounded-full", recording ? "bg-destructive text-destructive-foreground animate-pulse" : "glow bg-primary text-primary-foreground")}
        >
          {recording ? <Square className="size-9" /> : <Mic className="size-10" />}
        </button>
        <span className="font-display text-2xl font-bold tabular-nums">
          {String(Math.floor(secs / 60)).padStart(2, "0")}:{String(secs % 60).padStart(2, "0")}
        </span>
        <span className="text-xs text-muted-foreground">{recording ? "Grabando… toca para parar" : "Toca para grabar tu voz"}</span>
        {err && <span className="text-xs text-destructive">{err}</span>}
      </div>

      <section className="mt-4 rounded-3xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-bold"><Wand2 className="size-4 text-primary" /> Auto-Tune</span>
          <button type="button" onClick={() => setTuneOn((v) => !v)} className={cn("pressable rounded-full px-3 py-1 text-xs font-bold", tuneOn ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
            {tuneOn ? "Activado" : "Apagado"}
          </button>
        </div>
        <label className="mt-3 block text-xs text-muted-foreground">
          Intensidad: {strength >= 0.95 ? "Robótico" : strength <= 0.4 ? "Natural" : "Medio"}
          <input type="range" min={0.2} max={1} step={0.05} value={strength} onChange={(e) => setStrength(Number(e.target.value))} className="mt-1 w-full accent-primary" />
        </label>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {NOTE_NAMES.map((n, i) => (
            <button key={n} type="button" onClick={() => setKey(i)} className={cn("pressable rounded-lg px-2 py-1 text-xs font-bold", key === i ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{n}</button>
          ))}
        </div>
        <div className="mt-2 flex gap-1.5">
          {SCALES.map((s) => (
            <button key={s.v} type="button" onClick={() => setScale(s.v)} className={cn("pressable flex-1 rounded-lg py-1.5 text-xs font-bold", scale === s.v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{s.l}</button>
          ))}
        </div>
      </section>

      {raw && (
        <section className="mt-4 space-y-3 rounded-3xl border border-primary/40 bg-card p-4">
          <span className="font-bold">Tu toma {busy && <span className="text-xs text-muted-foreground">· aplicando Auto-Tune…</span>}</span>
          {preview && <audio controls src={preview.url} className="w-full" />}
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nombre del tema" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary" />
          <FilterChips options={GENRES} value={genre} onChange={setGenre} />
          <button type="button" disabled={!title.trim() || !preview || busy} onClick={save} className="pressable glow w-full rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-40">
            Guardar tema
          </button>
        </section>
      )}

      <h2 className="mt-6 mb-2 font-display font-bold">Mis grabaciones</h2>
      {songs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no tienes grabaciones.</p>
      ) : (
        <ul className="space-y-2">
          {songs.map((s) => <LocalRow key={s.id} song={s} onDelete={async () => { await deleteLocalSong(s.id); setSongs((l) => l.filter((x) => x.id !== s.id)); }} />)}
        </ul>
      )}
    </div>
  );
}

function LocalRow({ song, onDelete }: { song: LocalSong; onDelete: () => void }) {
  const [url] = useState(() => URL.createObjectURL(song.blob));
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
      <button type="button" aria-label={playing ? "Pausar" : "Reproducir"} onClick={() => (playing ? audio.current?.pause() : void audio.current?.play())} className="pressable flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{song.title}</p>
        <p className="text-xs text-muted-foreground">{song.genre} · {song.seconds}s</p>
      </div>
      <button type="button" aria-label="Borrar" onClick={onDelete} className="pressable p-2 text-muted-foreground"><Trash2 className="size-4" /></button>
      <audio ref={audio} src={url} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    </li>
  );
}
