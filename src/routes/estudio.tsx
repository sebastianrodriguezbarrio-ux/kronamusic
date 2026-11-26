import { createFileRoute } from "@tanstack/react-router";
import {
  Download,
  FolderOpen,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { StudioTimeline } from "@/components/krona/StudioTimeline";
import { FilterChips, inputClass, KButton, ScreenTitle } from "@/components/krona/ui";
import { GENRES, type Genre, type UploadMode } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { NOTE_NAMES, type Scale } from "@/lib/studio/autotune";
import {
  deleteLocalSong,
  listLocalSongs,
  saveLocalSong,
  type LocalSong,
} from "@/lib/studio/localSongs";
import {
  analyzeNote,
  encodeStereoWav,
  initialTracks,
  mixDuration,
  PRESETS,
  renderSession,
  type PresetId,
  type StudioTrack,
  type TrackFx,
} from "@/lib/studio/multitrack";
import { queueStudioPublication } from "@/lib/studio/session";

export const Route = createFileRoute("/estudio")({
  head: () => ({
    meta: [
      { title: "Estudio multipista · KRONA" },
      {
        name: "description",
        content:
          "Graba beat, voces y coros, mezcla con Auto-Pitch y exporta tu música desde el estudio KRONA.",
      },
      { property: "og:title", content: "Estudio multipista · KRONA" },
      {
        property: "og:description",
        content: "Cuatro pistas, presets vocales y mezcla estéreo con detección de nota estimada.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Estudio,
});
const time = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`;

function Estudio() {
  const { showAd, setStudioOpen } = useKrona();
  const [tracks, setTracks] = useState(initialTracks);
  const [selected, setSelected] = useState("track-1");
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [bpm, setBpm] = useState(120);
  const [key, setKey] = useState(0);
  const [scale, setScale] = useState<Scale>("menor");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState<Genre>("Trap");
  const [songs, setSongs] = useState<LocalSong[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [permission, setPermission] = useState("Solicitando permisos…");
  const [micAllowed, setMicAllowed] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const timer = useRef(0);
  const mounted = useRef(true);
  const operation = useRef(0);
  const transport = useRef({ offset: 0, started: 0 });
  const input = useRef<HTMLInputElement>(null);
  const active = tracks.find((t) => t.id === selected);
  const locked = busy || recording || countdown !== null;
  const hasAudio = tracks.some((t) => t.buffer);
  const duration = Math.max(15, mixDuration(tracks), cursor + (recording ? 3 : 0));

  const permissions = useCallback(async () => {
    setPermission("Solicitando permisos…");
    const storage = navigator.storage?.persist
      ? await navigator.storage.persist().catch(() => false)
      : false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      if (!mounted.current) return;
      setMicAllowed(true);
      setPermission(
        storage
          ? "Micrófono y almacenamiento persistente listos"
          : "Micrófono listo · almacenamiento local disponible",
      );
    } catch {
      if (!mounted.current) return;
      setMicAllowed(false);
      setPermission("Micrófono bloqueado · permite el acceso para grabar");
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void permissions();
    void listLocalSongs()
      .then((s) => {
        if (mounted.current) setSongs(s);
      })
      .catch(() => setErr("No se pudo abrir el almacenamiento local."));
    return () => {
      mounted.current = false;
      operation.current++;
      window.clearTimeout(timer.current);
      cancelAnimationFrame(raf.current);
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      sourceRef.current?.stop();
      void ctxRef.current?.close();
    };
  }, [permissions]);

  function change(id: string, patch: Partial<StudioTrack>) {
    stopTransport();
    setNote("");
    setTracks((previous) => previous.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }
  function effect(name: keyof TrackFx, value: number) {
    if (active) change(active.id, { fx: { ...active.fx, [name]: value } });
  }
  async function context() {
    const ctx = ctxRef.current ?? new AudioContext();
    ctxRef.current = ctx;
    await ctx.resume();
    return ctx;
  }
  async function decode(blob: Blob) {
    return (await context()).decodeAudioData(await blob.arrayBuffer());
  }
  function stopTransport() {
    cancelAnimationFrame(raf.current);
    if (sourceRef.current) {
      sourceRef.current.onended = null;
      sourceRef.current.stop();
      sourceRef.current = null;
    }
    setPlaying(false);
  }
  function followClock(ctx: AudioContext, offset: number) {
    transport.current = { offset, started: ctx.currentTime };
    const tick = () => {
      if (!mounted.current) return;
      setCursor(transport.current.offset + ctx.currentTime - transport.current.started);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }
  function playBuffer(ctx: AudioContext, buffer: AudioBuffer, offset: number, isBacking = false) {
    if (offset >= buffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => {
      if (!isBacking) {
        cancelAnimationFrame(raf.current);
        setPlaying(false);
        setCursor(buffer.duration);
      }
      sourceRef.current = null;
    };
    sourceRef.current = source;
    source.start(0, offset);
  }
  async function play() {
    if (playing) {
      stopTransport();
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const ctx = await context(),
        buffer = await renderSession(tracks, key, scale);
      if (!mounted.current) return;
      const offset = cursor >= buffer.duration ? 0 : cursor;
      setCursor(offset);
      playBuffer(ctx, buffer, offset);
      followClock(ctx, offset);
      setPlaying(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo reproducir.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  function stopRecording() {
    operation.current++;
    window.clearTimeout(timer.current);
    setCountdown(null);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    else streamRef.current?.getTracks().forEach((t) => t.stop());
    stopTransport();
    setRecording(false);
  }
  async function record() {
    if (recording || countdown !== null) {
      stopRecording();
      return;
    }
    if (!active) return;
    const target = active.id,
      startAt = cursor,
      token = ++operation.current;
    stopTransport();
    setErr("");
    setBusy(true);
    try {
      const ctx = await context();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      streamRef.current = stream;
      setMicAllowed(true);
      const backingTracks = tracks.filter((t) => t.id !== target);
      const backing = backingTracks.some((t) => t.buffer && !t.mute)
        ? await renderSession(backingTracks, key, scale)
        : null;
      if (!mounted.current || token !== operation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const chunks: Blob[] = [],
        recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (!mounted.current || !chunks.length) return;
        setBusy(true);
        try {
          const buffer = await decode(new Blob(chunks, { type: recorder.mimeType }));
          if (mounted.current) {
            setTracks((previous) =>
              previous.map((t) =>
                t.id === target ? { ...t, buffer, offset: startAt, fileName: "Toma grabada" } : t,
              ),
            );
            setNote("");
          }
        } catch {
          if (mounted.current) setErr("No se pudo guardar la toma. Intenta grabar otra vez.");
        } finally {
          if (mounted.current) setBusy(false);
        }
      };
      let beat = 4;
      setBusy(false);
      setCountdown(beat);
      const next = () => {
        if (!mounted.current || token !== operation.current) return;
        if (beat > 0) {
          const click = ctx.createOscillator(),
            gain = ctx.createGain();
          click.frequency.value = beat === 4 ? 1000 : 750;
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
          click.connect(gain).connect(ctx.destination);
          click.start();
          click.stop(ctx.currentTime + 0.07);
          setCountdown(beat--);
          timer.current = window.setTimeout(next, 60000 / bpm);
        } else {
          setCountdown(null);
          recorder.start();
          if (backing) playBuffer(ctx, backing, startAt, true);
          followClock(ctx, startAt);
          setRecording(true);
        }
      };
      next();
    } catch {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setErr("Permite el micrófono en los ajustes del teléfono o navegador.");
      setBusy(false);
      setCountdown(null);
    }
  }
  async function importAudio(file: File) {
    if (!active) return;
    const target = active.id;
    setBusy(true);
    setErr("");
    stopTransport();
    try {
      const buffer = await decode(file);
      change(target, { buffer, fileName: file.name, offset: cursor });
    } catch {
      setErr("No se pudo leer ese audio. Prueba con WAV, MP3 o M4A.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  async function mix() {
    const buffer = await renderSession(tracks, key, scale);
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const samples = buffer.getChannelData(c);
      for (let i = 0; i < mono.length; i++)
        mono[i] = (mono[i] ?? 0) + (samples[i] ?? 0) / buffer.numberOfChannels;
    }
    const detected = analyzeNote(mono, buffer.sampleRate);
    setNote(detected ? `${detected.note} · nota dominante estimada` : "Nota no concluyente");
    return { blob: encodeStereoWav(buffer), seconds: buffer.duration, note: detected?.note };
  }
  async function output(action: "save" | "export" | UploadMode) {
    stopTransport();
    setBusy(true);
    setErr("");
    try {
      const result = await mix(),
        name = title.trim() || "KRONA mezcla";
      if (action === "save") {
        const song: LocalSong = {
          id: crypto.randomUUID(),
          title: name,
          genre,
          createdAt: Date.now(),
          seconds: result.seconds,
          blob: result.blob,
          ...(result.note ? { note: result.note } : {}),
        };
        await saveLocalSong(song);
        setSongs((s) => [song, ...s]);
        showAd({ reason: "Tema guardado en tu teléfono", finishLabel: "Listo", seconds: 5 });
      } else if (action === "export") {
        const url = URL.createObjectURL(result.blob),
          a = document.createElement("a");
        a.href = url;
        a.download = `${name}${result.note ? `-${result.note}` : ""}.wav`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      } else {
        queueStudioPublication({
          file: new File([result.blob], `${name}.wav`, { type: "audio/wav" }),
          title: name,
          genre,
          mode: action,
        });
        setStudioOpen(true);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo exportar o guardar la mezcla.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto pb-8">
      <div className="px-4 pt-1">
        <ScreenTitle>Estudio</ScreenTitle>
        <div className="mt-2 flex items-start gap-2 text-[11px] text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1" role="status">
            {permission}
          </span>
          <KButton
            variant="ghost"
            size="iconSm"
            aria-label="Solicitar permisos"
            title="Solicitar permisos"
            onClick={() => void permissions()}
          >
            <Mic className="size-4" />
          </KButton>
        </div>
        <div className="my-4 flex flex-wrap items-center justify-between gap-3">
          <span
            className="font-mono text-2xl font-bold tabular-nums"
            aria-label="Posición de reproducción"
          >
            {time(cursor)}
          </span>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            BPM
            <input
              className="h-9 w-16 rounded-md border border-border bg-card px-2 text-center font-mono text-foreground"
              aria-label="Tempo BPM"
              type="number"
              min={40}
              max={240}
              value={bpm}
              disabled={locked}
              onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 120)))}
            />
          </label>
        </div>
      </div>
      <StudioTimeline
        tracks={tracks}
        selected={selected}
        cursor={cursor}
        duration={duration}
        disabled={locked}
        onSelect={setSelected}
        onSeek={(s) => {
          stopTransport();
          setCursor(s);
        }}
        onChange={change}
      />
      <div className="flex items-center justify-center gap-4 border-b border-border bg-card px-4 py-4">
        <KButton
          variant="soft"
          size="icon"
          disabled={locked}
          title="Volver al inicio"
          aria-label="Volver al inicio"
          onClick={() => {
            stopTransport();
            setCursor(0);
          }}
        >
          <RotateCcw className="size-4" />
        </KButton>
        <KButton
          variant="soft"
          size="icon"
          disabled={locked || !hasAudio}
          onClick={() => void play()}
          title={playing ? "Pausar mezcla" : "Reproducir mezcla"}
          aria-label={playing ? "Pausar mezcla" : "Reproducir mezcla"}
        >
          {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </KButton>
        <KButton
          variant={recording || countdown !== null ? "danger" : "primary"}
          className="size-14 rounded-full p-0"
          disabled={busy}
          title={
            recording || countdown !== null ? "Parar grabación" : `Grabar ${active?.name ?? "voz"}`
          }
          aria-label={
            recording || countdown !== null ? "Parar grabación" : `Grabar ${active?.name ?? "voz"}`
          }
          onClick={() => void record()}
        >
          {countdown !== null ? (
            <span className="text-xl font-bold">{countdown}</span>
          ) : recording ? (
            <Square className="size-5" />
          ) : (
            <Mic className="size-6" />
          )}
        </KButton>
        <KButton
          variant="soft"
          size="icon"
          disabled={!playing && !recording && countdown === null}
          title="Detener"
          aria-label="Detener"
          onClick={() => {
            stopRecording();
            setCursor(0);
          }}
        >
          <Square className="size-4" />
        </KButton>
      </div>
      {err && (
        <p role="alert" className="px-4 pt-3 text-xs text-destructive">
          {err}
        </p>
      )}
      {(recording || countdown !== null || busy) && (
        <p className="px-4 pt-3 text-xs text-primary" role="status">
          {busy
            ? "Procesando audio…"
            : countdown !== null
              ? `Entrada · ${countdown}`
              : `Grabando ${active?.name}`}
        </p>
      )}
      {!micAllowed && (
        <div className="px-4 pt-3">
          <KButton variant="outline" size="sm" onClick={() => void permissions()}>
            Permitir micrófono
          </KButton>
        </div>
      )}
      {active && (
        <section className="space-y-4 px-4 py-5" aria-label={`Mezcla de ${active.name}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold">
              <SlidersHorizontal className="size-4 text-primary" />
              {active.name}
            </h2>
            <div className="flex gap-1">
              <KButton
                variant="soft"
                size="iconSm"
                disabled={locked}
                title={`Importar audio en ${active.name}`}
                aria-label={`Importar audio en ${active.name}`}
                onClick={() => input.current?.click()}
              >
                <FolderOpen className="size-4" />
              </KButton>
              <KButton
                variant="ghost"
                size="iconSm"
                disabled={locked || !active.buffer}
                title={`Borrar toma de ${active.name}`}
                aria-label={`Borrar toma de ${active.name}`}
                onClick={() => change(active.id, { buffer: null, fileName: "", offset: 0 })}
              >
                <Trash2 className="size-4" />
              </KButton>
            </div>
          </div>
          <input
            ref={input}
            type="file"
            accept="audio/*"
            aria-label={`Audio para ${active.name}`}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importAudio(file);
            }}
          />
          <p className="truncate text-xs text-muted-foreground">
            {active.fileName || "Sin toma"}
            {active.buffer ? ` · ${active.buffer.duration.toFixed(1)}s` : ""}
          </p>
          <div className="grid grid-cols-2 gap-4">
            <Fader
              label="Volumen"
              value={active.gain}
              min={0}
              max={1.5}
              step={0.05}
              display={`${Math.round(active.gain * 100)}%`}
              disabled={locked}
              onChange={(gain) => change(active.id, { gain })}
            />
            <Fader
              label="Panorama"
              value={active.pan}
              min={-1}
              max={1}
              step={0.05}
              display={
                active.pan === 0
                  ? "Centro"
                  : `${Math.round(Math.abs(active.pan) * 100)}% ${active.pan < 0 ? "Izq." : "Der."}`
              }
              disabled={locked}
              onChange={(pan) => change(active.id, { pan })}
            />
          </div>
          <label className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            Inicio de toma (s)
            <input
              className="h-8 w-24 rounded-md border border-border bg-card px-2 text-foreground"
              type="number"
              aria-label="Inicio de toma"
              min={0}
              step={0.1}
              value={active.offset}
              disabled={locked || !active.buffer}
              onChange={(e) =>
                change(active.id, { offset: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </label>
          <label className="block text-xs font-semibold">
            <span className="mb-2 flex items-center gap-2">
              <Wand2 className="size-4 text-primary" />
              Preset vocal
            </span>
            <select
              className={inputClass}
              aria-label="Preset vocal"
              value={active.preset}
              disabled={locked}
              onChange={(e) => {
                const preset = e.target.value as PresetId;
                change(active.id, { preset, fx: { ...PRESETS[preset].fx } });
              }}
            >
              {Object.entries(PRESETS).map(([id, p]) => (
                <option key={id} value={id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted-foreground">
              Nota
              <select
                className={`${inputClass} mt-1`}
                aria-label="Nota Auto-Pitch"
                value={key}
                disabled={locked}
                onChange={(e) => {
                  stopTransport();
                  setKey(Number(e.target.value));
                }}
              >
                {NOTE_NAMES.map((n, i) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Escala
              <select
                className={`${inputClass} mt-1`}
                aria-label="Escala Auto-Pitch"
                value={scale}
                disabled={locked}
                onChange={(e) => {
                  stopTransport();
                  setScale(e.target.value as Scale);
                }}
              >
                <option value="menor">Menor</option>
                <option value="mayor">Mayor</option>
                <option value="cromatica">Cromática</option>
              </select>
            </label>
          </div>
          <Fader
            label="Auto-Pitch"
            value={active.fx.tune}
            min={0}
            max={1}
            step={0.05}
            display={`${Math.round(active.fx.tune * 100)}%`}
            disabled={locked}
            onChange={(v) => effect("tune", v)}
          />
          <details className="border-t border-border pt-3">
            <summary className="cursor-pointer text-xs font-bold">
              Ecualizador · Reverb · Delay
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {(["low", "mid", "high"] as const).map((name, i) => (
                <Fader
                  key={name}
                  label={["Graves", "Medios", "Agudos"][i] ?? "EQ"}
                  value={active.fx[name]}
                  min={-12}
                  max={12}
                  step={1}
                  display={`${active.fx[name]} dB`}
                  disabled={locked}
                  onChange={(v) => effect(name, v)}
                />
              ))}
              <Fader
                label="Reverb"
                value={active.fx.reverb}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(active.fx.reverb * 100)}%`}
                disabled={locked}
                onChange={(v) => effect("reverb", v)}
              />
              <Fader
                label="Delay: tiempo"
                value={active.fx.delayTime}
                min={0.05}
                max={1}
                step={0.025}
                display={`${Math.round(active.fx.delayTime * 1000)} ms`}
                disabled={locked}
                onChange={(v) => effect("delayTime", v)}
              />
              <Fader
                label="Delay: repeticiones"
                value={active.fx.delayFeedback}
                min={0}
                max={0.85}
                step={0.05}
                display={`${Math.round(active.fx.delayFeedback * 100)}%`}
                disabled={locked}
                onChange={(v) => effect("delayFeedback", v)}
              />
              <Fader
                label="Delay: mezcla"
                value={active.fx.delayMix}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(active.fx.delayMix * 100)}%`}
                disabled={locked}
                onChange={(v) => effect("delayMix", v)}
              />
            </div>
          </details>
        </section>
      )}
      <section className="space-y-3 border-t border-border px-4 py-5" aria-label="Exportación">
        <h2 className="font-bold">Tu mezcla</h2>
        <input
          className={inputClass}
          aria-label="Nombre del tema"
          placeholder="Nombre del tema"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <FilterChips options={GENRES} value={genre} onChange={setGenre} />
        {note && (
          <p role="status" className="text-xs text-primary">
            {note}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <KButton
            variant="outline"
            disabled={locked || !hasAudio}
            onClick={() => void output("export")}
          >
            <Download className="size-4" />
            WAV
          </KButton>
          <KButton
            disabled={locked || !hasAudio || !title.trim()}
            onClick={() => void output("save")}
          >
            <Save className="size-4" />
            Guardar
          </KButton>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <KButton
            variant="soft"
            className="text-xs"
            disabled={locked || !hasAudio || !title.trim()}
            onClick={() => void output("Demo (Feedback)")}
          >
            <Upload className="size-3.5" />
            Demo · 30s
          </KButton>
          <KButton
            variant="soft"
            className="text-xs"
            disabled={locked || !hasAudio || !title.trim()}
            onClick={() => void output("Lanzamiento")}
          >
            <Upload className="size-3.5" />
            Lanzamiento
          </KButton>
        </div>
      </section>
      <section className="border-t border-border px-4 pt-5">
        <h2 className="mb-3 font-bold">Mis grabaciones</h2>
        {!songs.length ? (
          <p className="text-xs text-muted-foreground">Sin grabaciones guardadas.</p>
        ) : (
          <ul className="space-y-2">
            {songs.map((song) => (
              <LocalRow
                key={song.id}
                song={song}
                onDelete={async () => {
                  try {
                    await deleteLocalSong(song.id);
                    setSongs((s) => s.filter((t) => t.id !== song.id));
                  } catch {
                    setErr("No se pudo borrar la grabación.");
                  }
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
function Fader({
  label,
  value,
  min,
  max,
  step,
  display,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block min-w-0 text-[11px] text-muted-foreground">
      <span className="flex flex-wrap justify-between gap-1">
        <span>{label}</span>
        <span className="text-foreground">{display}</span>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-primary"
      />
    </label>
  );
}
function LocalRow({ song, onDelete }: { song: LocalSong; onDelete: () => void }) {
  const [url, setUrl] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const value = URL.createObjectURL(song.blob);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [song.blob]);
  return (
    <li className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
      <KButton
        size="iconSm"
        variant="soft"
        aria-label={playing ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
        onClick={() => {
          if (playing) audio.current?.pause();
          else void audio.current?.play();
        }}
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </KButton>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{song.title}</p>
        <p className="text-[11px] text-muted-foreground">
          {song.genre} · {Math.round(song.seconds)}s{song.note ? ` · ${song.note}` : ""}
        </p>
      </div>
      <KButton variant="ghost" size="iconSm" aria-label={`Borrar ${song.title}`} onClick={onDelete}>
        <Trash2 className="size-4" />
      </KButton>
      <audio
        ref={audio}
        src={url || undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </li>
  );
}
