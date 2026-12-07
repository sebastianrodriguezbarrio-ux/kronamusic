import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Circle,
  Download,
  FileAudio,
  Pause,
  Play,
  Repeat,
  Rocket,
  SkipBack,
  Sparkles,
  Timer,
} from "lucide-react";
import { KButton } from "./ui";
import { StudioTimeline } from "./StudioTimeline";
import { cn } from "@/lib/utils";
import { useKrona } from "@/lib/krona/store";
import { NOTE_NAMES, type Scale } from "@/lib/studio/autotune";
import {
  PRESETS,
  audibleTracks,
  encodeStereoWav,
  initialTracks,
  mixDuration,
  renderSession,
  type PresetId,
  type StudioTrack,
} from "@/lib/studio/multitrack";
import { queueStudioPublication } from "@/lib/studio/session";
import { openBandLab } from "@/lib/studio/bandlab";

const SCALES: { id: Scale; label: string }[] = [
  { id: "cromatica", label: "Cromática" },
  { id: "mayor", label: "Mayor" },
  { id: "menor", label: "Menor" },
];
const STYLES = [
  { label: "Natural", tune: 0.25 },
  { label: "Classic", tune: 0.5 },
  { label: "Duet", tune: 0.75 },
  { label: "Hard Tune", tune: 1 },
];
const fmt = (s: number) =>
  `${Math.floor(s / 60)}:${Math.floor(s % 60)
    .toString()
    .padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;

export function KronaStudio() {
  const { setStudioOpen, toast } = useKrona();
  const [tracks, setTracks] = useState<StudioTrack[]>(initialTracks);
  const [selected, setSelected] = useState("track-0");
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [loop, setLoop] = useState(false);
  const [bpm, setBpm] = useState(90);
  const [metro, setMetro] = useState(false);
  const [key, setKey] = useState(0);
  const [scale, setScale] = useState<Scale>("cromatica");
  const [panel, setPanel] = useState<"fx" | "pitch">("fx");
  const [busy, setBusy] = useState("");
  const ctxRef = useRef<AudioContext | null>(null);
  const nodes = useRef<AudioScheduledSourceNode[]>([]);
  const raf = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const duration = Math.max(16, mixDuration(tracks) + 2);
  const track = tracks.find((t) => t.id === selected) ?? tracks[0];
  const update = (id: string, value: Partial<StudioTrack>) =>
    setTracks((all) => all.map((t) => (t.id === id ? { ...t, ...value } : t)));
  const ctx = () => (ctxRef.current ??= new AudioContext());

  function stop() {
    nodes.current.forEach((n) => {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    });
    nodes.current = [];
    cancelAnimationFrame(raf.current);
    setPlaying(false);
  }

  function start(from: number) {
    stop();
    const ac = ctx();
    void ac.resume();
    const t0 = ac.currentTime + 0.05;
    for (const t of audibleTracks(tracks)) {
      if (!t.buffer || t.offset + t.buffer.duration <= from) continue;
      const src = ac.createBufferSource();
      src.buffer = t.buffer;
      const low = ac.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 200;
      low.gain.value = t.fx.low;
      const high = ac.createBiquadFilter();
      high.type = "highshelf";
      high.frequency.value = 4000;
      high.gain.value = t.fx.high;
      const gain = ac.createGain();
      gain.gain.value = t.gain;
      const pan = ac.createStereoPanner();
      pan.pan.value = t.pan;
      src.connect(low).connect(high).connect(gain).connect(pan).connect(ac.destination);
      const delay = Math.max(0, t.offset - from);
      src.start(t0 + delay, Math.max(0, from - t.offset));
      nodes.current.push(src);
    }
    if (metro) {
      const beat = 60 / bpm;
      const first = Math.ceil(from / beat);
      for (let b = first; b * beat < duration; b++) {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.frequency.value = b % 4 === 0 ? 1600 : 1000;
        const at = t0 + b * beat - from;
        g.gain.setValueAtTime(0.25, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
        osc.connect(g).connect(ac.destination);
        osc.start(at);
        osc.stop(at + 0.06);
        nodes.current.push(osc);
      }
    }
    setPlaying(true);
    const end = mixDuration(tracks) || duration;
    const tick = () => {
      const pos = from + ac.currentTime - t0;
      if (pos >= end && !recorder.current) {
        if (loop) return start(0);
        stop();
        setCursor(0);
        return;
      }
      setCursor(Math.max(from, pos));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  useEffect(() => () => stop(), []);

  async function decode(blob: Blob) {
    return ctx().decodeAudioData(await blob.arrayBuffer());
  }

  async function importFile(file: File | undefined) {
    if (!file || !track) return;
    try {
      update(track.id, { buffer: await decode(file), fileName: file.name, offset: 0 });
    } catch {
      toast("No se pudo leer ese audio.");
    }
  }

  async function toggleRecord() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (!track) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false },
      });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      const offset = cursor;
      const id = track.id;
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((s) => s.stop());
        recorder.current = null;
        setRecording(false);
        stop();
        try {
          const buffer = await decode(new Blob(chunks, { type: rec.mimeType }));
          update(id, { buffer, offset, fileName: "Grabación" });
        } catch {
          toast("No se pudo guardar la toma.");
        }
      };
      recorder.current = rec;
      start(cursor);
      rec.start();
      setRecording(true);
    } catch {
      toast("Permite el micrófono para grabar.");
    }
  }

  async function render() {
    setBusy("Mezclando…");
    try {
      return await renderSession(tracks, key, scale);
    } catch (e) {
      toast(e instanceof Error ? e.message : "No se pudo mezclar.");
      return null;
    } finally {
      setBusy("");
    }
  }

  async function download() {
    const out = await render();
    if (!out) return;
    const url = URL.createObjectURL(encodeStereoWav(out));
    const a = document.createElement("a");
    a.href = url;
    a.download = "krona-mezcla.wav";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function launch() {
    const out = await render();
    if (!out) return;
    const file = new File([encodeStereoWav(out)], "krona-mezcla.wav", { type: "audio/wav" });
    queueStudioPublication({ file, title: "", genre: "Trap", mode: "Lanzamiento" });
    setStudioOpen(true);
  }

  function autoMix() {
    setTracks((all) =>
      all.map((t, i) =>
        t.buffer ? { ...t, gain: i === 0 ? 0.7 : 1, pan: i === 2 ? -0.25 : i === 3 ? 0.25 : 0 } : t,
      ),
    );
    toast("AutoMix aplicado: voz al frente, beat de fondo.");
  }

  if (!track) return null;
  const knob = Math.round(track.fx.tune * 100);

  return (
    <div className="flex h-full flex-col overflow-y-auto pb-6">
      <header className="flex items-center gap-2 px-3 pb-2 pt-1">
        <h1 className="font-display text-2xl font-bold">Estudio</h1>
        <label className="ml-auto flex items-center gap-1 rounded-full bg-card px-2 py-1 text-xs">
          <span className="text-muted-foreground">BPM</span>
          <input
            type="number"
            min={40}
            max={220}
            value={bpm}
            onChange={(e) => setBpm(Math.min(220, Math.max(40, Number(e.target.value) || 90)))}
            className="w-10 bg-transparent text-center font-mono text-foreground outline-hidden"
          />
        </label>
        <KButton
          variant={metro ? "primary" : "soft"}
          className="size-8 rounded-full p-0"
          aria-label="Metrónomo"
          aria-pressed={metro}
          onClick={() => setMetro((m) => !m)}
        >
          <Timer className="size-4" />
        </KButton>
        <KButton variant="soft" className="h-8 rounded-full px-3 text-xs" onClick={autoMix}>
          <Sparkles className="size-3.5" /> AutoMix
        </KButton>
      </header>

      <StudioTimeline
        tracks={tracks}
        selected={selected}
        cursor={Math.min(cursor, duration)}
        duration={duration}
        disabled={recording}
        onSelect={setSelected}
        onSeek={(s) => {
          setCursor(s);
          if (playing) start(s);
        }}
        onChange={update}
      />

      <div className="flex items-center justify-center gap-4 border-b border-border py-3">
        <KButton
          variant="ghost"
          className="size-10 rounded-full p-0"
          aria-label="Volver al inicio"
          onClick={() => {
            setCursor(0);
            if (playing) start(0);
          }}
        >
          <SkipBack className="size-5" />
        </KButton>
        <KButton
          variant="soft"
          className="size-12 rounded-full p-0"
          aria-label={playing ? "Pausa" : "Reproducir"}
          disabled={recording}
          onClick={() => (playing ? stop() : start(cursor))}
        >
          {playing ? <Pause className="size-6" /> : <Play className="size-6" />}
        </KButton>
        <button
          type="button"
          aria-label={recording ? "Detener grabación" : "Grabar"}
          onClick={() => void toggleRecord()}
          className={cn(
            "flex size-16 items-center justify-center rounded-full border-4 border-destructive/40 bg-destructive text-white",
            recording && "animate-pulse",
          )}
        >
          {recording ? <span className="size-5 rounded-sm bg-white" /> : <Circle className="size-6 fill-current" />}
        </button>
        <KButton
          variant={loop ? "primary" : "ghost"}
          className="size-10 rounded-full p-0"
          aria-label="Loop"
          aria-pressed={loop}
          onClick={() => setLoop((l) => !l)}
        >
          <Repeat className="size-5" />
        </KButton>
        <span className="w-14 font-mono text-xs text-muted-foreground">{fmt(cursor)}</span>
      </div>

      <section className="space-y-3 px-3 pt-3" aria-label={`Ajustes de ${track.name}`}>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
            {track.name}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {track.fileName || "Sin audio: graba o importa"}
          </span>
          <KButton variant="soft" className="h-8 rounded-full px-3 text-xs" onClick={() => fileInput.current?.click()}>
            <FileAudio className="size-3.5" /> Importar
          </KButton>
          <input
            ref={fileInput}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              void importFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-muted-foreground">Volumen {Math.round(track.gain * 100)}%</span>
            <input type="range" min={0} max={1.5} step={0.01} value={track.gain}
              onChange={(e) => update(track.id, { gain: Number(e.target.value) })}
              className="w-full accent-[#B8FF00]" />
          </label>
          <label className="space-y-1">
            <span className="text-muted-foreground">
              Paneo {track.pan === 0 ? "C" : track.pan < 0 ? `L${Math.round(-track.pan * 100)}` : `R${Math.round(track.pan * 100)}`}
            </span>
            <input type="range" min={-1} max={1} step={0.05} value={track.pan}
              onChange={(e) => update(track.id, { pan: Number(e.target.value) })}
              className="w-full accent-[#B8FF00]" />
          </label>
        </div>

        <div className="flex gap-2">
          {(["fx", "pitch"] as const).map((p) => (
            <KButton key={p} variant={panel === p ? "primary" : "soft"} className="h-8 flex-1 rounded-full text-xs"
              onClick={() => setPanel(p)}>
              {p === "fx" ? "+Fx Presets" : "AutoPitch"}
            </KButton>
          ))}
        </div>

        {panel === "fx" ? (
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PRESETS) as PresetId[]).map((id) => (
              <button key={id} type="button"
                onClick={() => update(track.id, { preset: id, fx: { ...PRESETS[id].fx } })}
                className={cn(
                  "rounded-2xl border p-3 text-left text-sm font-semibold",
                  track.preset === id ? "border-primary bg-primary/10 text-primary" : "border-border bg-card",
                )}>
                {PRESETS[id].name}
                <span className="block text-[10px] font-normal text-muted-foreground">
                  Reverb {Math.round(PRESETS[id].fx.reverb * 100)}% · Eco {Math.round(PRESETS[id].fx.delayMix * 100)}%
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl bg-card p-3">
            <div className="flex gap-2">
              <select value={key} onChange={(e) => setKey(Number(e.target.value))}
                className="flex-1 rounded-full bg-elevated px-3 py-1.5 text-sm" aria-label="Tonalidad">
                {NOTE_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
              <select value={scale} onChange={(e) => setScale(e.target.value as Scale)}
                className="flex-1 rounded-full bg-elevated px-3 py-1.5 text-sm" aria-label="Escala">
                {SCALES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="relative flex size-32 items-center justify-center rounded-full border-4 border-border bg-background"
                style={{ background: `conic-gradient(#B8FF00 ${knob * 2.7}deg, transparent 0)` }}>
                <div className="flex size-24 flex-col items-center justify-center rounded-full bg-background">
                  <span className="font-display text-3xl font-bold">{knob}</span>
                  <span className="text-[10px] text-muted-foreground">AutoPitch</span>
                </div>
              </div>
              <input type="range" min={0} max={1} step={0.01} value={track.fx.tune} aria-label="Intensidad de afinación"
                onChange={(e) => update(track.id, { fx: { ...track.fx, tune: Number(e.target.value) } })}
                className="w-full accent-[#B8FF00]" />
            </div>
            <div className="grid grid-cols-4 gap-1">
              {STYLES.map((s) => (
                <KButton key={s.label} variant={track.fx.tune === s.tune ? "primary" : "soft"}
                  className="h-8 rounded-full px-1 text-[11px]"
                  onClick={() => update(track.id, { fx: { ...track.fx, tune: s.tune } })}>
                  {s.label}
                </KButton>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">La afinación y los efectos se aplican al exportar la mezcla.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-2">
          <KButton variant="soft" disabled={!!busy || recording} onClick={() => void download()}>
            <Download className="size-4" /> {busy || "Descargar WAV"}
          </KButton>
          <KButton disabled={!!busy || recording} onClick={() => void launch()}>
            <Rocket className="size-4" /> Lanzar a KRONA
          </KButton>
        </div>
        <KButton variant="ghost" className="w-full text-xs" onClick={() => void openBandLab().catch(() => toast("No se pudo abrir BandLab."))}>
          <ArrowUpRight className="size-4" /> Abrir en BandLab
        </KButton>
      </section>
    </div>
  );
}
