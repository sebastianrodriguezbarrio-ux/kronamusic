import { createFileRoute } from "@tanstack/react-router";
import { Download, Layers, Mic, Pause, Play, SlidersHorizontal, Square, Trash2, Upload, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { FilterChips, ScreenTitle } from "@/components/krona/ui";
import { GENRES, type Genre } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { autotune, encodeWav, NOTE_NAMES, type Scale } from "@/lib/studio/autotune";
import { deleteLocalSong, listLocalSongs, saveLocalSong, type LocalSong } from "@/lib/studio/localSongs";
import { DEFAULT_FX, renderMix, type Fx } from "@/lib/studio/mixer";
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
  const [ch2, setCh2] = useState<AudioBuffer | null>(null);
  const [ch2Name, setCh2Name] = useState("");
  const [rec2, setRec2] = useState(false);
  const [fx, setFx] = useState<Fx>(DEFAULT_FX);
  const setF = (k: keyof Fx) => (v: number) => setFx((f) => ({ ...f, [k]: v }));

  async function decode(blob: Blob) {
    const ctx = new AudioContext();
    try { return await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { void ctx.close(); }
  }
  async function importCh2(file: File) {
    try { setCh2(await decode(file)); setCh2Name(file.name); } catch { setErr("No se pudo leer ese audio."); }
  }
  async function toggleRec2() {
    if (rec2) { rec.current?.stop(); setRec2(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => { stream.getTracks().forEach((t) => t.stop()); setCh2(await decode(new Blob(chunks))); setCh2Name("Voz 2 grabada"); };
      r.start(); rec.current = r; setRec2(true);
    } catch { setErr("Necesitamos permiso del micrófono para grabar."); }
  }
  function exportMix() {
    if (!preview) return;
    const a = document.createElement("a");
    a.href = preview.url; a.download = `${title.trim() || "krona-mezcla"}.wav`; a.click();
  }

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
    let cancelled = false;
    const id = window.setTimeout(async () => {
      const data = raw.getChannelData(0);
      const tuned = tuneOn ? autotune(data, raw.sampleRate, { key, scale, strength }) : data;
      const out = await renderMix(tuned, raw.sampleRate, ch2, fx);
      if (cancelled) return;
      const blob = encodeWav(out, raw.sampleRate);
      setPreview((p) => { if (p) URL.revokeObjectURL(p.url); return { url: URL.createObjectURL(blob), blob }; });
      setBusy(false);
    }, 250);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, [raw, tuneOn, key, scale, strength, ch2, fx]);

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

      <section className="mt-4 rounded-3xl border border-border bg-card p-4">
        <span className="flex items-center gap-2 font-bold"><Layers className="size-4 text-primary" /> Canal 2 · beat o segunda voz</span>
        <p className="mt-1 text-xs text-muted-foreground">{ch2Name || "Sube un beat o graba otra voz encima."}</p>
        <div className="mt-3 flex gap-2">
          <label className="pressable flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-muted py-2 text-xs font-bold">
            <Upload className="size-3.5" /> Subir audio
            <input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCh2(f); }} />
          </label>
          <button type="button" onClick={toggleRec2} disabled={recording} className={cn("pressable flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold", rec2 ? "bg-destructive text-destructive-foreground animate-pulse" : "bg-muted")}>
            {rec2 ? <Square className="size-3.5" /> : <Mic className="size-3.5" />} {rec2 ? "Parar" : "Grabar voz 2"}
          </button>
          {ch2 && <button type="button" aria-label="Quitar canal 2" onClick={() => { setCh2(null); setCh2Name(""); }} className="pressable rounded-xl bg-muted px-3"><Trash2 className="size-3.5" /></button>}
        </div>
        <Knob label="Volumen voz" value={fx.vol1} min={0} max={1.5} step={0.05} onChange={setF("vol1")} />
        <Knob label="Volumen canal 2" value={fx.vol2} min={0} max={1.5} step={0.05} onChange={setF("vol2")} />
      </section>

      <section className="mt-4 rounded-3xl border border-border bg-card p-4">
        <span className="flex items-center gap-2 font-bold"><SlidersHorizontal className="size-4 text-primary" /> Efectos</span>
        <p className="mt-3 text-xs font-bold">Ecualizador</p>
        <Knob label={`Graves ${fx.low} dB`} value={fx.low} min={-12} max={12} step={1} onChange={setF("low")} />
        <Knob label={`Medios ${fx.mid} dB`} value={fx.mid} min={-12} max={12} step={1} onChange={setF("mid")} />
        <Knob label={`Agudos ${fx.high} dB`} value={fx.high} min={-12} max={12} step={1} onChange={setF("high")} />
        <p className="mt-3 text-xs font-bold">Reverb</p>
        <Knob label={`Cantidad ${Math.round(fx.reverb * 100)}%`} value={fx.reverb} min={0} max={1} step={0.05} onChange={setF("reverb")} />
        <p className="mt-3 text-xs font-bold">Delay</p>
        <Knob label={`Tiempo ${Math.round(fx.delayTime * 1000)} ms`} value={fx.delayTime} min={0.05} max={1} step={0.01} onChange={setF("delayTime")} />
        <Knob label={`Repeticiones ${Math.round(fx.delayFeedback * 100)}%`} value={fx.delayFeedback} min={0} max={0.85} step={0.05} onChange={setF("delayFeedback")} />
        <Knob label={`Cantidad ${Math.round(fx.delayMix * 100)}%`} value={fx.delayMix} min={0} max={1} step={0.05} onChange={setF("delayMix")} />
      </section>

      {raw && (
        <section className="mt-4 space-y-3 rounded-3xl border border-primary/40 bg-card p-4">
          <span className="font-bold">Tu toma {busy && <span className="text-xs text-muted-foreground">· mezclando…</span>}</span>
          {preview && <audio controls src={preview.url} className="w-full" />}
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nombre del tema" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary" />
          <FilterChips options={GENRES} value={genre} onChange={setGenre} />
          <button type="button" disabled={!title.trim() || !preview || busy} onClick={save} className="pressable glow w-full rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-40">
            Guardar tema
          </button>
          <button type="button" disabled={!preview || busy} onClick={exportMix} className="pressable flex w-full items-center justify-center gap-2 rounded-xl border border-border-strong py-3 font-bold disabled:opacity-40">
            <Download className="size-4" /> Exportar mezcla (WAV)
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

function Knob({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="mt-2 block text-xs text-muted-foreground">
      {label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-primary" />
    </label>
  );
}
