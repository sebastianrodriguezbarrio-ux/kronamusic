import { useEffect, useRef, useState } from "react";
import { beatWindow, softenTake } from "@/lib/studio/live";
import { requestStudioMicrophone } from "@/lib/studio/microphone";
import { DEFAULT_MIC, MIC_CODE, levelTake, readMicSetup } from "@/lib/studio/micSetup";
import { StudioMicSetup } from "./StudioMicSetup";
import { useBlocker } from "@tanstack/react-router";
import { FACTORY_PRESETS, PRESET_GROUPS, searchPresets, type PresetGroup } from "@/lib/studio/factoryPresets";
import { createPocket } from "@/lib/studio/pocket";
import { packProject, unpackProject } from "@/lib/studio/projects";
import type { EqProposal } from "@/lib/studio/autoEq";
import { showInterstitialAd } from "@/lib/admobRewarded";
import { trackClips, clipEnd, clipDb, splitClip, withClipDb, composeClips, moveClip, punchIn, type Clip } from "@/lib/studio/clips";
import { suggestMix, type MixSuggestion } from "@/lib/studio/suggestions";
import { ArrowLeft, ArrowUpRight, Circle, Download, FileAudio, ImagePlus, Redo2, Undo2, Pause, Play, Repeat, Rocket, SkipBack, Sparkles, Timer } from "lucide-react";
import { KButton, Sheet } from "./ui";
import { FxSection, StudioSelect } from "./StudioControls";
import { swapTrackAudio, type TrackPlayback } from "@/lib/studio/playback";
import { deletePersonalPreset, listPersonalPresets, personalPreset, savePersonalPreset, type PersonalPreset } from "@/lib/studio/presets";
import { StudioTimeline } from "./StudioTimeline";
import { FxGraphic, Knob, NoteKeys, VuMeter } from "./StudioFaceplates";
import { takeLatency, trimHead } from "@/lib/studio/latency";
import { nativeNoiseReady, nativeFullEngine, nativeFxPlatform, nativeResidual, prepareNativeFx, prepareNativeTrack } from "@/lib/studio/nativeFx";
import { TAKE_RATE, beginTake, cancelTake, disableNativeTake, endTake, micChoiceReady, nativeTakeReady, sendBacking, takeTiming } from "@/lib/studio/nativeTake";
import { cn } from "@/lib/utils";
import { useKrona } from "@/lib/krona/store";
import { NOTE_NAMES, type Scale } from "@/lib/studio/autotune";
import { effectiveFx, needsTune, prepareTrackProcessors, audibleTracks, createTrackChain, encodeStereoWav, initialTracks, createReverbBus, monoMix, tunedCopy, mixDuration, pushHistory, redoHistory, renderSession, undoHistory, type FxModule, type History, type StudioTrack } from "@/lib/studio/multitrack";
import { analyzeAudio, tuneAudio } from "@/lib/studio/analysis";
import type { BeatKey } from "@/lib/studio/keyDetection";
import type { PitchPoint } from "@/lib/studio/pitchCurve";
import { queueStudioPublication, takeLibraryItem } from "@/lib/studio/session";
import { StudioLibrary } from "./StudioLibrary";
import { createMasterChain, DEFAULT_MASTER, MASTER_STYLES, type MasterSettings } from "@/lib/studio/mastering";
import { audioName, deliverAudio } from "@/lib/studio/download";
import { VIDEO_FORMATS, recordVideo, videoName, type VideoFormat } from "@/lib/studio/videoExport";
/** 80 Hz low-cut on fresh takes: removes air bumps and screen taps before tuning and compression. */
async function lowCut(buffer: AudioBuffer) {
  const off = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  const src = off.createBufferSource(), hp = off.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = 80; hp.Q.value = 0.707;
  src.buffer = buffer; src.connect(hp).connect(off.destination); src.start();
  return off.startRendering();
}
import { encodeMp3 } from "@/lib/krona/audio-conversion";
import { listLocalSongs, saveLocalSong, type LocalSong } from "@/lib/studio/localSongs";

const SCALES: { id: Scale; label: string }[] = [{ id: "cromatica", label: "Cromática" }, { id: "mayor", label: "Mayor" }, { id: "menor", label: "Menor" }];
const STYLES = [{ label: "Natural", tune: 0.25 }, { label: "Pop", tune: 0.55 }, { label: "R&B", tune: 0.7 }, { label: "Hip Hop / Trap", tune: 1 }, { label: "Reggaetón", tune: 0.95 }];
const FX_KNOBS = [["gate", "KRONA Gate", "Puerta de ruido: limpia el fondo entre frases"], ["deess", "KRONA S-Clean", "De-esser: suaviza las eses"], ["comp", "KRONA CL-Tube", "Compresor: controla la dinámica"], ["limit", "KRONA Wall", "Limitador: frena los picos"], ["saturation", "KRONA Heat", "Saturación: calor y carácter"], ["doubler", "KRONA Wide", "Doubler estéreo: voz más ancha"], ["phone", "KRONA Radio", "Teléfono / radio para intros"], ["delayMix", "KRONA Echo", "Delay: ecos al ritmo"], ["reverb", "KRONA Space", "Reverb: espacio para la voz"]] as const;
type StudioSnapshot = { tracks: StudioTrack[]; mastering: MasterSettings };
const fmt = (s: number) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${Math.floor(s % 60).toString().padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;

function PitchGraph({ points, cursor, offset }: { points: PitchPoint[]; cursor: number; offset: number }) {
  const min = Math.min(...points.map((p) => p.midi), 60) - 1;
  const max = Math.max(...points.map((p) => p.midi), 72) + 1;
  const end = points.at(-1)?.time || 1;
  const coords = (target: boolean) => points.map((p) => `${p.time / end * 300},${65 - ((target ? p.target : p.midi) - min) / (max - min) * 55}`).join(" ");
  return <div className="rounded-xl border border-border bg-background p-3">
    <p className="mb-1 text-[10px] font-semibold tracking-widest text-muted-foreground">AFINACIÓN · VOZ / NOTA OBJETIVO</p>
    {points.length ? <svg viewBox="0 0 300 75" className="h-20 w-full" role="img" aria-label="Notas detectadas en la toma y notas objetivo de la escala">
      {[15, 35, 55].map((y) => <line key={y} x1="0" x2="300" y1={y} y2={y} className="stroke-border" />)}
      <polyline points={coords(true)} fill="none" className="stroke-primary" strokeWidth="1.5" />
      <polyline points={coords(false)} fill="none" className="stroke-foreground" strokeWidth="1.5" />
      <line data-studio-playhead data-from={offset} data-span={end} data-width="300" x1={Math.max(0, Math.min(300, (cursor - offset) / end * 300))} x2={Math.max(0, Math.min(300, (cursor - offset) / end * 300))} y1="0" y2="75" className="stroke-primary" opacity="0.5" />
    </svg> : <p className="py-5 text-center text-xs text-muted-foreground">Graba o importa una voz para ver sus notas.</p>}
  </div>;
}

/** Only small live indicators redraw; the full studio never follows the audio clock. */
function useLivePosition(position: { current: number }, playing: boolean, fallback: number) {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = -Infinity;
    const tick = (now: number) => {
      if (now - last >= 50) { setValue(position.current); last = now; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [position, playing]);
  return playing ? value : fallback;
}
function StudioMeters({ tracks, selected, position, playing, disabled, onSelect, onChange }: {
  tracks: StudioTrack[]; selected: string; position: { current: number }; playing: boolean; disabled: boolean;
  onSelect: (id: string) => void; onChange: (id: string, value: Partial<StudioTrack>) => void;
}) {
  const cursor = useLivePosition(position, playing, 0);
  return (
      <div className="grid grid-cols-5 gap-2">{tracks.map((t, i) => {
        const sample = Math.max(0, Math.floor((cursor - t.offset) * (t.buffer?.sampleRate || 44100)));
        const data = t.buffer?.getChannelData(0);
        let power = 0; if (playing && data && !t.mute && audibleTracks(tracks).includes(t)) for (let n = sample; n < Math.min(data.length, sample + 256); n++) power += data[n]! ** 2;
        const level = Math.min(1, Math.sqrt(power / 256) * t.gain * 3);
        return <div key={t.id} className="flex flex-col gap-1"><button type="button" onClick={() => onSelect(t.id)} aria-pressed={selected === t.id} className={cn("text-xs font-bold", selected === t.id ? "text-primary" : "text-muted-foreground")}>P{i + 1}</button><div className="h-1.5 overflow-hidden rounded bg-background" role="meter" aria-label={`Nivel de ${t.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}><div className="h-full bg-primary" style={{ width: `${level * 100}%` }} /></div><input aria-label={`Volumen de ${t.name}`} type="range" min={0} max={1.5} step={0.01} value={t.gain} disabled={disabled} onChange={(e) => onChange(t.id, { gain: Number(e.target.value) })} className="w-full accent-primary" /><span className="text-center text-[10px] text-muted-foreground">{Math.round(t.gain * 100)}%</span></div>;
      })}</div>
  );
}
function LiveNotes({ points, track, position, playing, root, scale, disabled, onRoot }: {
  points: PitchPoint[]; track: StudioTrack; position: { current: number }; playing: boolean; root: number; scale: Scale; disabled: boolean; onRoot: (n: number) => void;
}) {
  const cursor = useLivePosition(position, playing, 0);
  const sung = playing && !track.fx.bypass?.tune && track.fx.tune > 0 && track.id !== "track-0" ? points.find((p) => p.time >= cursor - track.offset) : undefined;
  const live = sung && sung.time - (cursor - track.offset) < 0.2 ? ((Math.round(sung.target) % 12) + 12) % 12 : null;
  return <NoteKeys root={root} scale={scale} live={live} disabled={disabled} onRoot={onRoot} />;
}
function LiveReduction({ playing, position, read }: { playing: boolean; position: { current: number }; read: () => number }) {
  useLivePosition(position, playing, 0);
  return <VuMeter reduction={playing ? read() : 0} />;
}

export function KronaStudio() {
  const { setStudioOpen, toast, user, verified } = useKrona();
  const [noiseReady, setNoiseReady] = useState(false);
  useEffect(() => { let active = true; void nativeNoiseReady().then((ready) => { if (active) setNoiseReady(ready); }); return () => { active = false; }; }, []);
  useEffect(() => { void requestStudioMicrophone(); }, []);
  const saveAudio = async (blob: Blob, name: string) => { setBusy("Guardando archivo…"); try { toast(await deliverAudio(blob, name)); } catch { toast("No se pudo guardar el audio en el teléfono."); } finally { setBusy(""); } };
  const [tracks, setTracks] = useState<StudioTrack[]>(initialTracks);
  const [selected, setSelected] = useState("track-0");
  const [title, setTitle] = useState("Mi Tema 01");
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [loop, setLoop] = useState(false);
  const [bpm, setBpm] = useState(90);
  const [metro, setMetro] = useState(false);
  const [key, setKey] = useState(0);
  const [scale, setScale] = useState<Scale>("cromatica");
  const [panel, setPanel] = useState<"fx" | "eq" | "mix">("fx");
  const [view, setView] = useState<"studio" | "export">("studio");
  const [busy, setBusy] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [keyResult, setKeyResult] = useState<BeatKey | null>(null);
  const [keyStatus, setKeyStatus] = useState("Importa un beat para detectar su tonalidad.");
  const [points, setPoints] = useState<PitchPoint[]>([]);
  const [mastering, setMastering] = useState<MasterSettings>(DEFAULT_MASTER);
  const masterRef = useRef<ReturnType<typeof createMasterChain> | null>(null);
  const masterValue = useRef(mastering); masterValue.current = mastering;
  const [library, setLibrary] = useState<LocalSong[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [mp3, setMp3] = useState<File | null>(null);
  const owner = user?.uid ?? "test";
  const [presetQuery, setPresetQuery] = useState("");
  const [presetGroup, setPresetGroup] = useState<PresetGroup>("base");
  const [pocket, setPocket] = useState(true);
  const [eqProposal, setEqProposal] = useState<{ result: EqProposal; tracks: StudioTrack[]; mastering: MasterSettings; key: number; scale: Scale; pocket: boolean } | null>(null);
  const [notice, setNotice] = useState(false);
  const [micAsk, setMicAsk] = useState(false);
  const [recordCorrection, setRecordCorrection] = useState(0);
  const [clipMenu, setClipMenu] = useState<{ trackId: string; clipId: string } | null>(null);
  const [mixIdeas, setMixIdeas] = useState<MixSuggestion[] | null>(null);
  const [saved, setSaved] = useState<{ tracks: StudioTrack[]; mastering: MasterSettings; key: number; scale: Scale; bpm: number; title: string; pocket: boolean } | null>(null);
  const dirty = recording || ((tracks.some((t) => t.buffer || t.clips?.length) || !!saved?.tracks.some((t) => t.buffer || t.clips?.length)) && (!saved || saved.tracks !== tracks || saved.mastering !== mastering || saved.key !== key || saved.scale !== scale || saved.bpm !== bpm || saved.title !== title || saved.pocket !== pocket));
  const blocker = useBlocker({ shouldBlockFn: () => dirty, enableBeforeUnload: dirty, withResolver: true });
  const [presets, setPresets] = useState<PersonalPreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [presetDialog, setPresetDialog] = useState(false);
  const [deletePreset, setDeletePreset] = useState<PersonalPreset | null>(null);
  const sources = useRef(new Map<string, TrackPlayback>());
  const clock = useRef({ from: 0, at: 0 });
  const tuneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tuneJob = useRef(0);
  const tuneAbort = useRef<AbortController | null>(null);
  const playPosition = useRef(0);
  const [tuning, setTuning] = useState(false);
  const latestTracks = useRef(tracks); latestTracks.current = tracks;
  const [output, setOutput] = useState<AudioBuffer | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodes = useRef<AudioScheduledSourceNode[]>([]);
  const raf = useRef(0);
  const liveSurface = useRef<HTMLDivElement>(null);
  const metroTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);
  const keyJob = useRef(0);
  const manualKey = useRef(0);
  const mounted = useRef(true);
  const recorder = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeTake = useRef<{ id: string; offset: number; release: () => void } | null>(null);
  const backing = useRef<{ tracks: StudioTrack[]; key: number; scale: Scale; mastering: MasterSettings; pocket: boolean; out: AudioBuffer } | null>(null);
  const cache = useRef<{ tracks: StudioTrack[]; key: number; scale: Scale; mastering: MasterSettings; pocket: boolean; out: AudioBuffer } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const videoAbort = useRef<AbortController | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const [cover, setCover] = useState<{ file: File; url: string } | null>(null);
  const [history, setHistory] = useState<History<StudioSnapshot>>({ past: [], future: [] });
  const lastEdit = useRef({ key: "", at: 0 });
  const nativeChains = useRef(new Set<string>());
  const chains = useRef(new Map<string, ReturnType<typeof createTrackChain>>());
  const tuned = useRef(new Map<string, { src: AudioBuffer; tune: number; pitch: number; key: number; scale: Scale; out: AudioBuffer }>());
  const pocketNodes = useRef<AudioNode[]>([]);
  const reverbBus = useRef<ReturnType<typeof createReverbBus> | null>(null);
  const duration = Math.max(16, mixDuration(tracks) + 3);
  const track = tracks.find((t) => t.id === selected) ?? tracks[0];
  // Larger audio blocks than the default: effects have room to run, so busy phones drop out far less.
  const ctx = () => (ctxRef.current ??= new AudioContext({ latencyHint: "playback" }));

  function stop() {
    if (metroTimer.current) { clearInterval(metroTimer.current); metroTimer.current = null; }
    if (mounted.current && sources.current.size) setCursor(playPosition.current);
    generation.current++;
    tuneJob.current++;
    tuneAbort.current?.abort();
    if (tuneTimer.current) clearTimeout(tuneTimer.current);
    if (mounted.current) setTuning(false);
    nodes.current.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
    nodes.current = [];
    sources.current.forEach((s) => { s.source.disconnect(); s.envelope.disconnect(); }); sources.current.clear();
    chains.current.forEach((c) => c.disconnect());
    chains.current.clear(); nativeChains.current.clear();
    pocketNodes.current.forEach((n) => n.disconnect()); pocketNodes.current = [];
    reverbBus.current?.disconnect(); reverbBus.current = null;
    masterRef.current?.disconnect(); masterRef.current = null;
    cancelAnimationFrame(raf.current);
    if (mounted.current) setPlaying(false);
  }
  const update = (id: string, value: Partial<StudioTrack>) => {
    // Knob drags coalesce into one undo step; structural edits restart playback.
    const editKey = id + Object.keys(value).join(), now = Date.now();
    if (editKey !== lastEdit.current.key || now - lastEdit.current.at > 800) setHistory((h) => pushHistory(h, { tracks, mastering }));
    lastEdit.current = { key: editKey, at: now };
    const liveOnly = Object.keys(value).every((k) => k === "gain" || k === "pan" || k === "fx" || k === "preset");
    const prev = tracks.find((t) => t.id === id);
    const tuneChanged = value.fx && prev && (effectiveFx(value.fx, id === "track-0").tune !== effectiveFx(prev.fx, id === "track-0").tune || effectiveFx(value.fx, id === "track-0").pitch !== effectiveFx(prev.fx, id === "track-0").pitch);
    const next = tracks.map((t) => t.id === id ? { ...t, ...value } : t);
    latestTracks.current = next; setTracks(next); setOutput(null); setMp3(null);
    if (!playing || recording) return;
    const chain = chains.current.get(id), t = next.find((x) => x.id === id);
    if (liveOnly && t) {
      // With the C++ engine every effect arrives in the re-prepared audio: never start the browser's own reverb or doubler meanwhile.
      const baked = nativeChains.current.has(id);
      chain?.apply(baked || nativeFullEngine() ? { ...t, fx: nativeResidual(t.fx), open: baked && nativeFullEngine() } : t);
      if (tuneChanged || (value.fx && (nativeFxPlatform() || nativeChains.current.has(id)))) scheduleTuning(next, id);
      return;
    }
    void start(playPosition.current, false, next);
  };
  function scheduleTuning(list: StudioTrack[], onlyId?: string) {
    const job = ++tuneJob.current, playback = generation.current;
    if (tuneTimer.current) clearTimeout(tuneTimer.current);
    // A newer knob position makes the running analysis useless: stop it instead of letting it finish.
    tuneAbort.current?.abort();
    const abort = new AbortController(); tuneAbort.current = abort;
    setTuning(true);
    tuneTimer.current = setTimeout(() => {
      void (async () => {
        try {
          const targets = onlyId ? audibleTracks(list).filter((t) => t.id === onlyId) : audibleTracks(list);
          for (const t of targets) {
            const prepared = await preparedBuffer(t, abort.signal);
            const buffer = prepared?.buffer;
            if (!mounted.current || job !== tuneJob.current || playback !== generation.current) return;
            const old = sources.current.get(t.id), chain = chains.current.get(t.id);
            if (!buffer || !old || !chain || old.source.buffer === buffer) continue;
            const ac = ctx(), position = clock.current.from + ac.currentTime - clock.current.at;
            const next = swapTrackAudio(ac, old, chain.input, buffer, position, t.offset);
            if (next) {
              chain.apply({ ...t, fx: prepared!.fx, open: prepared!.open });
              if (prepared!.native) nativeChains.current.add(t.id); else nativeChains.current.delete(t.id);
              sources.current.set(t.id, next); nodes.current = nodes.current.filter((n) => n !== old.source); nodes.current.push(next.source); }
          }
        } catch { if (mounted.current && job === tuneJob.current) toast("No se pudo actualizar el sonido; se conserva la escucha anterior."); }
        finally { if (mounted.current && job === tuneJob.current) setTuning(false); }
      })();
    }, 300);
  }

  function restore(value: StudioSnapshot | undefined) {
    if (!value) return;
    stop(); setTracks(value.tracks); setMastering(value.mastering); setOutput(null); lastEdit.current = { key: "", at: 0 };
  }
  const undo = () => { const r = undoHistory(history, { tracks, mastering }); if (r) { setHistory(r.h); restore(r.value); } };
  const redo = () => { const r = redoHistory(history, { tracks, mastering }); if (r) { setHistory(r.h); restore(r.value); } };
  async function tunedBuffer(t: StudioTrack, signal?: AbortSignal) {
    t = { ...t, fx: effectiveFx(t.fx, t.id === "track-0") };
    if (!t.buffer || !needsTune(t.fx)) return t.buffer;
    const c = tuned.current.get(t.id);
    if (c && c.src === t.buffer && c.tune === t.fx.tune && c.pitch === (t.fx.pitch ?? 0) && c.key === key && c.scale === scale) return c.out;
    const out = tunedCopy(ctx(), t.buffer, await tuneAudio(t.buffer, monoMix(t.buffer), t.buffer.sampleRate, { key, scale, strength: t.fx.tune, shift: t.fx.pitch ?? 0 }, signal));
    tuned.current.set(t.id, { src: t.buffer, tune: t.fx.tune, pitch: t.fx.pitch ?? 0, key, scale, out });
    return out;
  }

  async function preparedBuffer(t: StudioTrack, signal?: AbortSignal) {
    const fx = effectiveFx(t.fx, t.id === "track-0");
    // Android with the C++ engine: K-Tune, effects, Wide and Space are prepared there in one go.
    const whole = t.buffer ? await prepareNativeTrack(t.buffer, fx, key, scale, ctx(), signal) : null;
    if (whole) return whole;
    const buffer = await tunedBuffer(t, signal);
    if (!buffer) return null;
    return prepareNativeFx(buffer, fx, ctx(), signal);
  }

  async function prepareMix() {
    if (!audibleTracks(tracks).length) return null;
    if (cache.current?.tracks === tracks && cache.current.key === key && cache.current.scale === scale && cache.current.mastering === mastering && cache.current.pocket === pocket) return cache.current.out;
    const out = await renderSession(tracks, key, scale, true, mastering, pocket);
    cache.current = { tracks, key, scale, mastering, pocket, out };
    return out;
  }

  /** Move only the clock/playheads: avoid re-rendering the whole FX rack while playing or recording. */
  function paintPosition() {
    const surface = liveSurface.current;
    const time = surface?.querySelector('[data-studio-clock]');
    if (time && time.textContent !== fmt(playPosition.current)) time.textContent = fmt(playPosition.current);
    surface?.querySelectorAll<SVGLineElement>('[data-studio-playhead]').forEach((line) => {
      const origin = Number(line.dataset['from'] ?? 0), span = Number(line.dataset['span'] ?? 1);
      const width = Number(line.dataset["width"] ?? 1000);
      const x = Math.max(0, Math.min(width, (playPosition.current - origin) / span * width));
      line.setAttribute('x1', String(x)); line.setAttribute('x2', String(x));
    });
  }

  async function start(from: number, forRecording = false, list = tracks): Promise<boolean> {
    stop();
    const job = generation.current;
    setBusy("Preparando escucha…");
    try {
      const ac = ctx();
      await ac.resume();
      await prepareTrackProcessors(ac);
      const sel = audibleTracks(list);
      const buffers = await Promise.all(sel.map((t) => preparedBuffer(t)));
      if (!mounted.current || generation.current !== job) return false;
      const t0 = ac.currentTime + 0.05;
      clock.current = { from, at: t0 };
      const master = createMasterChain(ac, ac.destination); master.apply(masterValue.current); masterRef.current = master;
      const reverb = createReverbBus(ac, master.input); reverbBus.current = reverb;
      const mixEnd = Math.max(mixDuration(sel), ...sel.map((t, i) => t.offset + (buffers[i]?.buffer.duration ?? 0)));
      const out = sel.length ? { duration: mixEnd } : null;
      sel.forEach((t, i) => {
        const prepared = buffers[i], buf = prepared?.buffer;
        if (!buf || from >= t.offset + buf.duration) return;
        const chain = createTrackChain(ac, master.input, reverb); chain.apply({ ...t, fx: prepared!.fx, open: prepared!.open }); chains.current.set(t.id, chain);
        if (prepared!.native) nativeChains.current.add(t.id);
        const src = ac.createBufferSource(), envelope = ac.createGain(); src.buffer = buf;
        const input = pocket && t.id === "track-0" && mixEnd > from ? createPocket(ac, chain.input, sel, mixEnd - from, from, t0) : chain.input;
        if (input !== chain.input) pocketNodes.current.push(input);
        src.connect(envelope).connect(input);
        sources.current.set(t.id, { source: src, envelope });
        const delay = Math.max(0, t.offset - from);
        const begin = t0 + delay, local = Math.max(0, from - t.offset), endAt = begin + buf.duration - local;
        const fade = Math.min(0.005, (endAt - begin) / 2);
        envelope.gain.setValueAtTime(0, begin);
        envelope.gain.linearRampToValueAtTime(1, begin + fade);
        envelope.gain.setValueAtTime(1, endAt - fade);
        envelope.gain.linearRampToValueAtTime(0, endAt);
        src.start(begin, local); nodes.current.push(src);
      });
      if (metro) {
        const beat = 60 / bpm;
        let next = Math.ceil(from / beat);
        const schedule = () => {
          const window = beatWindow(next, beat, from, t0, ac.currentTime, forRecording ? Infinity : out?.duration || duration);
          next = window.next;
          for (const { index, at } of window.beats) {
            const osc = ac.createOscillator(), gain = ac.createGain();
            osc.frequency.value = index % 4 === 0 ? 1600 : 1000;
            gain.gain.setValueAtTime(0.2, at); gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
            osc.connect(gain).connect(ac.destination);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); nodes.current = nodes.current.filter((n) => n !== osc); };
            osc.start(at); osc.stop(at + 0.06); nodes.current.push(osc);
          }
        };
        schedule(); metroTimer.current = setInterval(schedule, 50);
      }
      setPlaying(true);
      const end = out?.duration || duration;
      playPosition.current = from;
      const tick = () => {
        if (!mounted.current || generation.current !== job) return;
        const pos = from + Math.max(0, ac.currentTime - t0);
        if (pos >= end && !forRecording) {
          if (loop) { void start(0); return; }
          stop(); setCursor(0); return;
        }
        playPosition.current = Math.max(from, pos);
        paintPosition();
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
      return true;
    } catch (e) { toast(e instanceof Error ? e.message : "No se pudo reproducir."); return false; }
    finally { if (mounted.current) setBusy(""); }
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; videoAbort.current?.abort(); keyJob.current++; stop(); recorder.current?.stop(); streamRef.current?.getTracks().forEach((s) => s.stop()); if (nativeTake.current) { nativeTake.current.release(); nativeTake.current = null; cancelTake(); } void ctxRef.current?.close(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPoints([]);
    if (track?.buffer) void analyzeAudio<PitchPoint[]>("curve", track.buffer.getChannelData(0), track.buffer.sampleRate, { key, scale })
      .then((result) => { if (!cancelled) setPoints(result); }).catch(() => { /* waveform remains available */ });
    return () => { cancelled = true; };
  }, [track?.buffer, key, scale]);

  async function detectKey(buffer: AudioBuffer | null) {
    if (!buffer) { toast("Primero importa un beat en la pista 1."); return; }
    const job = ++keyJob.current, manual = manualKey.current;
    setDetecting(true); setKeyStatus("Analizando las notas del beat…"); setKeyResult(null);
    try {
      const mono = new Float32Array(buffer.length);
      for (let c = 0; c < buffer.numberOfChannels; c++) { const data = buffer.getChannelData(c); for (let i = 0; i < mono.length; i++) mono[i] = mono[i]! + data[i]! / buffer.numberOfChannels; }
      const result = await analyzeAudio<BeatKey | null>("key", mono, buffer.sampleRate);
      if (!mounted.current || keyJob.current !== job) return;
      setKeyResult(result);
      if (!result) setKeyStatus("Sin tonalidad clara. Elige nota y escala manualmente.");
      else if (manualKey.current !== manual) setKeyStatus(`Sugerencia: ${result.label}. Se conserva tu ajuste manual.`);
      else if (result.confidence < 0.55) setKeyStatus(`Sugerencia: ${result.label}. Confianza baja; confírmala antes de aplicarla.`);
      else { setKey(result.key); setScale(result.scale); setOutput(null); setKeyStatus(`Aplicada: ${result.label}. Estimación; puedes corregirla.`); }
    } catch { if (keyJob.current === job) setKeyStatus("No se pudo analizar. Puedes elegir la tonalidad manualmente."); }
    finally { if (mounted.current && keyJob.current === job) setDetecting(false); }
  }

  async function importFile(file: File | undefined) {
    if (!file || !track) return;
    const id = track.id;
    setBusy("Leyendo audio…");
    try {
      const buffer = await ctx().decodeAudioData(await file.arrayBuffer());
      if (!mounted.current) return;
      update(id, { buffer, fileName: file.name, offset: 0, clips: undefined });
      if (id === "track-0") void detectKey(buffer);
    } catch { toast("No se pudo leer ese audio."); } finally { setBusy(""); }
  }

  /**
   * Android app: the other tracks are rendered once and handed to the device's audio engine, which plays them
   * and records the mic outside the WebView, so no live effect chain runs while singing.
   * Returns false when the engine is missing or fails, and the browser recorder takes over.
   */
  async function recordNative(id: string, offset: number): Promise<boolean> {
    stop(); setBusy("Preparando grabación…");
    try {
      const others = tracks.filter((t) => t.id !== id);
      let mix: AudioBuffer | null = null;
      if (audibleTracks(others).length) {
        const c = backing.current;
        mix = c && c.key === key && c.scale === scale && c.mastering === mastering && c.pocket === pocket && c.tracks.length === others.length && c.tracks.every((t, i) => t === others[i])
          ? c.out : await renderSession(others, key, scale, true, mastering, pocket);
        backing.current = { tracks: others, key, scale, mastering, pocket, out: mix };
        await sendBacking(mix);
      }
      if (!mounted.current) return true;
      await ctxRef.current?.suspend().catch(() => undefined);
      const release = await beginTake({ startMs: offset * 1000, bpm: metro ? bpm : 0, backing: !!mix, mic: MIC_CODE[(readMicSetup() ?? DEFAULT_MIC).mode], onError: () => { if (nativeTake.current) { toast("La grabación se interrumpió. Se guarda lo grabado."); void finishNative(); } } });
      if (!mounted.current) { release(); cancelTake(); return true; }
      nativeTake.current = { id, offset, release };
    } catch (e) {
      if ((e as { code?: string } | null)?.code === "MIC_DENIED") { toast("Permite el micrófono para grabar."); return true; }
      disableNativeTake(); return false;
    } finally { if (mounted.current) setBusy(""); }
    setRecording(true); setPlaying(true); playPosition.current = offset;
    const job = generation.current, began = performance.now();
    const tick = () => {
      if (!mounted.current || generation.current !== job) return;
      playPosition.current = offset + (performance.now() - began) / 1000;
      paintPosition();
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return true;
  }
  async function finishNative() {
    const take = nativeTake.current;
    if (!take) return;
    nativeTake.current = null; take.release();
    setRecording(false); stop(); setBusy("Guardando toma…");
    try {
      const { samples, latencyMs } = await endTake();
      if (!mounted.current) return;
      if (samples.length < TAKE_RATE / 10) { toast("No se grabó audio. Intenta una nueva toma."); return; }
      const ac = ctx(), raw = ac.createBuffer(1, samples.length, TAKE_RATE);
      raw.getChannelData(0).set(samples);
      // The engine measures how early the take started; that head is removed so the voice lands on the beat.
      const { head, shift } = takeTiming(latencyMs, recordCorrection);
      const buffer = softenTake(levelTake(trimHead(ac, await lowCut(raw), head), (readMicSetup() ?? DEFAULT_MIC).boost));
      if (mounted.current) await placeTake(take.id, buffer, take.offset + shift);
    } catch { if (mounted.current) toast("No se pudo guardar la toma."); }
    finally { if (mounted.current) setBusy(""); }
  }

  async function toggleRecord() {
    if (recording) { if (nativeTake.current) void finishNative(); else recorder.current?.stop(); return; }
    if (!track || busy) return;
    if (nativeTakeReady() && await recordNative(track.id, playing ? playPosition.current : cursor)) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: 48000, channelCount: 1 } });
      if (!mounted.current) { stream.getTracks().forEach((s) => s.stop()); return; }
      streamRef.current = stream;
      const chunks: Blob[] = [], rec = new MediaRecorder(stream, { audioBitsPerSecond: 256000 }), offset = playing ? playPosition.current : cursor, id = track.id;
      let head = 0;
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onerror = () => { stream.getTracks().forEach((s) => s.stop()); recorder.current = null; streamRef.current = null; setRecording(false); stop(); toast("La grabación se interrumpió. Intenta una nueva toma."); };
      rec.onstop = async () => {
        stream.getTracks().forEach((s) => s.stop()); streamRef.current = null; recorder.current = null;
        if (!mounted.current) return;
        setRecording(false); stop(); setBusy("Guardando toma…");
        try {
          const buffer = softenTake(levelTake(trimHead(ctx(), await lowCut(await ctx().decodeAudioData(await new Blob(chunks, { type: rec.mimeType }).arrayBuffer())), head), (readMicSetup() ?? DEFAULT_MIC).boost));
          if (mounted.current) await placeTake(id, buffer, offset);
        } catch { if (mounted.current) toast("No se pudo guardar la toma."); }
        finally { if (mounted.current) setBusy(""); }
      };
      recorder.current = rec;
      if (!await start(offset, true)) { stream.getTracks().forEach((s) => s.stop()); recorder.current = null; return; }
      // The take starts before the beat is heard; that head is removed so the voice lands on the beat.
      const ac = ctx(), input = (stream.getAudioTracks()[0]?.getSettings() as { latency?: number } | undefined)?.latency;
      head = takeLatency({ playAt: clock.current.at, recAt: ac.currentTime, base: ac.baseLatency, output: ac.outputLatency, ...(input ? { input } : {}), correction: recordCorrection / 1000 });
      rec.onstart = () => {
        head = takeLatency({ playAt: clock.current.at, recAt: ac.currentTime, base: ac.baseLatency, output: ac.outputLatency, ...(input ? { input } : {}), correction: recordCorrection / 1000 });
      };
      rec.start(); setRecording(true);
    } catch { streamRef.current?.getTracks().forEach((s) => s.stop()); recorder.current = null; stop(); toast("Permite el micrófono para grabar."); }
  }

  // First visit on this phone: the artist tries the three microphones once and keeps one.
  useEffect(() => {
    if (readMicSetup()) return;
    let live = true;
    void micChoiceReady().then((ok) => { if (ok && live) setMicAsk(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    setNotice(localStorage.getItem(`krona-studio-notice-${owner}`) !== "1");
    const stored = Number(localStorage.getItem(`krona-record-correction-${owner}`));
    setRecordCorrection(Number.isFinite(stored) ? Math.max(-200, Math.min(500, stored)) : 0);
  }, [owner]);

  useEffect(() => {
    let cancelled = false;
    setLibrary([]);
    const pendingId = takeLibraryItem(owner);
    void listLocalSongs(owner).then((songs) => { if (!cancelled) { setLibrary(songs); const pendingSong = songs.find((s) => s.id === pendingId); if (pendingSong) void loadSong(pendingSong); } }).catch(() => toast("No se pudo abrir la biblioteca local."));
    return () => { cancelled = true; };
  }, [owner]);
  useEffect(() => {
    let active = true; setPresets([]);
    void listPersonalPresets(owner).then((items) => { if (active) setPresets(items); }).catch(() => toast("No se pudieron abrir tus presets."));
    return () => { active = false; };
  }, [owner]);
  useEffect(() => { if (sources.current.size) scheduleTuning(latestTracks.current); }, [key, scale]);
  async function savePreset() {
    if (!track) return;
    try { await savePersonalPreset(personalPreset(owner, presetName, track.fx, key, scale)); setPresets(await listPersonalPresets(owner)); setPresetDialog(false); setPresetName(""); toast("Preset guardado en este dispositivo."); }
    catch (e) { toast(e instanceof Error ? e.message : "No se pudo guardar el preset."); }
  }
  const changeMaster = (next: MasterSettings) => {
    const now = Date.now();
    if (lastEdit.current.key !== "master" || now - lastEdit.current.at > 800) setHistory((h) => pushHistory(h, { tracks, mastering }));
    lastEdit.current = { key: "master", at: now };
    setMastering(next); masterValue.current = next; masterRef.current?.apply(next); setOutput(null); setMp3(null);
  };
  async function saveProject() {
    if (!tracks.some((t) => t.buffer || t.clips?.length)) { toast("Importa o graba audio primero."); return; }
    const snapshot = { tracks, mastering, key, scale, bpm, title, pocket };
    setBusy("Guardando proyecto multipista…");
    try {
      const project = packProject(tracks, { mastering, key, scale, bpm, cursor: playing ? playPosition.current : cursor, pocket, ...(cover ? { cover: cover.file } : {}) });
      await saveLocalSong({ id: crypto.randomUUID(), owner, title: title.trim() || "Mi proyecto", genre: "Trap", createdAt: Date.now(), seconds: mixDuration(tracks), blob: new Blob([]), project });
      setLibrary(await listLocalSongs(owner)); setSaved(snapshot); toast("Proyecto guardado con todos sus canales y efectos.");
    } catch { toast("No se pudo guardar el proyecto. Revisa el espacio del dispositivo."); }
    finally { setBusy(""); }
  }
  function takeOf(clips: Clip[]) {
    const take = composeClips(clips);
    let buffer: AudioBuffer | null = null;
    if (take) { buffer = ctx().createBuffer(take.channels.length, take.channels[0]!.length, take.sampleRate); take.channels.forEach((c, i) => buffer!.copyToChannel(new Float32Array(c), i)); }
    return { buffer, offset: take?.offset ?? 0 };
  }
  function editClips(id: string, clips: Clip[]) {
    update(id, { clips, ...takeOf(clips) });
  }
  /** A take on a channel that already has audio replaces only the stretch it covers; the rest of the channel stays. */
  async function placeTake(id: string, buffer: AudioBuffer, offset: number) {
    const target = tracks.find((t) => t.id === id), old = target ? trackClips(target) : [];
    const rate = old[0]?.sampleRate;
    if (!rate) { update(id, { buffer, offset, fileName: "Grabación", clips: undefined }); return; }
    let take = buffer;
    if (take.sampleRate !== rate) {
      const off = new OfflineAudioContext(take.numberOfChannels, Math.ceil(take.duration * rate), rate), src = off.createBufferSource();
      src.buffer = take; src.connect(off.destination); src.start(); take = await off.startRendering();
      if (!mounted.current) return;
    }
    const fresh: Clip = { id: crypto.randomUUID(), start: Math.max(0, offset), gain: 1, mute: false, sampleRate: rate, channels: Array.from({ length: take.numberOfChannels }, (_, c) => take.getChannelData(c)) };
    const clips = punchIn(old, fresh, () => crypto.randomUUID());
    update(id, { clips, ...takeOf(clips), fileName: "Grabación" });
    if (clips.length > 1) toast("Toma añadida. Lo demás del canal se conserva; puedes deshacer.");
  }
  /** Long-press drag on the timeline: both channels change in one undo step. */
  function dropClip(fromId: string, clipId: string, toId: string, at: number) {
    const source = tracks.find((t) => t.id === fromId), target = tracks.find((t) => t.id === toId);
    if (!source || !target) return;
    const moved = moveClip(trackClips(source), fromId === toId ? null : trackClips(target), clipId, at, crypto.randomUUID());
    if (!moved) return;
    setHistory((h) => pushHistory(h, { tracks, mastering })); lastEdit.current = { key: "", at: 0 };
    const next = tracks.map((t) => {
      const clips = t.id === fromId ? moved.from : t.id === toId ? moved.to : null;
      if (!clips) return t;
      if (!clips.length) return { ...t, clips: undefined, buffer: null, offset: 0, fileName: "" };
      return { ...t, clips, ...takeOf(clips), fileName: t.fileName || source.fileName || "Audio" };
    });
    latestTracks.current = next; setTracks(next); setOutput(null); setMp3(null); setSelected(toId);
    if (fromId !== toId) toast(`Audio pasado a ${target.name}`);
    if (playing && !recording) void start(playPosition.current, false, next);
  }
  async function saveMix() {
    if (!output || !mp3 || !title.trim()) { toast("Ponle un nombre y prepara la mezcla primero."); return; }
    setBusy("Guardando en biblioteca…");
    try {
      await saveLocalSong({ id: crypto.randomUUID(), owner, title: title.trim(), genre: "Trap", createdAt: Date.now(), seconds: output.duration, blob: encodeStereoWav(output), mp3 });
      setLibrary(await listLocalSongs(owner)); toast("Canción guardada en este dispositivo.");
    } catch { toast("No se pudo guardar. Revisa el espacio disponible del dispositivo."); }
    finally { setBusy(""); }
  }
  async function loadSong(song: LocalSong) {
    stop(); setBusy("Abriendo canción…");
    try {
      if (song.project) {
        const p = song.project, next = unpackProject(p, (channels, length, rate) => ctx().createBuffer(channels, length, rate));
        next.sort((a, b) => ["track-0", "track-1", "track-4", "track-2", "track-3"].indexOf(a.id) - ["track-0", "track-1", "track-4", "track-2", "track-3"].indexOf(b.id));
        for (const t of next) { if (t.id === "track-1") t.name = "Voz Líder 1"; }
        setTracks(next); setMastering(p.mastering); setKey(p.key); setScale(p.scale); setBpm(p.bpm); setPocket(p.pocket); setCursor(p.cursor); setTitle(song.title);
        setHistory({ past: [], future: [] }); setSaved({ tracks: next, mastering: p.mastering, key: p.key, scale: p.scale, bpm: p.bpm, title: song.title, pocket: p.pocket });
        if (cover) URL.revokeObjectURL(cover.url);
        setCover(p.cover ? { file: p.cover, url: URL.createObjectURL(p.cover) } : null);
        setSelected(next[0]?.id ?? "track-0"); setOutput(null); setMp3(null); setLibraryOpen(false); setView("studio"); toast("Proyecto abierto con sus canales y efectos."); return;
      }
      const buffer = await ctx().decodeAudioData(await song.blob.arrayBuffer());
      const next = initialTracks(); next[0] = { ...next[0]!, buffer, gain: 1, fileName: audioName(song.title, "wav") };
      setHistory((h) => pushHistory(h, { tracks, mastering })); setTracks(next); setTitle(song.title); setMastering(DEFAULT_MASTER); setOutput(null); setCursor(0); setLibraryOpen(false); setView("studio");
      toast("Mezcla cargada en Beat. No recupera las pistas separadas.");
    } catch { toast("No se pudo abrir el audio guardado."); }
    finally { setBusy(""); }
  }
  async function exportMix() {
    stop(); setView("export"); setOutput(null); setMp3(null); setBusy(verified ? "Mezclando tu tema…" : "Mezclando tu tema… Puede aparecer un anuncio en Android.");
    try {
      // Rendering and the ad are independent: a failed ad must never discard the mix.
      if (!verified && audibleTracks(tracks).length) void showInterstitialAd().catch(() => {});
      const out = await prepareMix(); if (!out) throw new Error("Activa al menos una pista con audio."); const encoded = await encodeMp3(Array.from({ length: Math.min(2, out.numberOfChannels) }, (_, c) => out.getChannelData(c)), out.sampleRate, audioName(title, "mp3"));
      if (mounted.current) { setOutput(out); setMp3(encoded); } }
    catch (e) { toast(e instanceof Error ? e.message : "No se pudo mezclar."); setView("studio"); }
    finally { if (mounted.current) setBusy(""); }
  }
  async function makeVideo(format: VideoFormat) {
    if (!output) return;
    const abort = new AbortController(); videoAbort.current = abort;
    setVideoBusy(true); setBusy("Creando video… 0%");
    try {
      const { blob, ext } = await recordVideo({ buffer: output, cover: cover?.file ?? null, title, format, signal: abort.signal, onProgress: (p) => { if (mounted.current && !abort.signal.aborted) setBusy(`Creando video… ${Math.round(p * 100)}%`); } });
      if (mounted.current) toast(await deliverAudio(blob, videoName(title, format, ext)));
    } catch (e) { if (mounted.current && !abort.signal.aborted) toast(e instanceof Error ? e.message : "No se pudo crear el video."); }
    finally { videoAbort.current = null; if (mounted.current) { setVideoBusy(false); setBusy(""); } }
  }
  function download() {
    if (output) void saveAudio(encodeStereoWav(output), audioName(title, "wav"));
  }
  function launch() {
    if (!output) return;
    const file = new File([encodeStereoWav(output)], audioName(title, "wav"), { type: "audio/wav" });
    queueStudioPublication({ file, title: title.trim(), genre: "Trap", mode: "Lanzamiento", cover: cover?.file }); setStudioOpen(true);
  }
  function autoMix() {
    if (playing) stop();
    setHistory((h) => pushHistory(h, { tracks, mastering }));
    setTracks((all) => all.map((t, i) => t.buffer ? { ...t, gain: i === 0 ? 0.7 : 1, pan: t.id === "track-2" ? -0.25 : t.id === "track-3" ? 0.25 : 0 } : t));
    setPocket(true); setOutput(null); setMp3(null); toast("AutoMix aplicado: voz al frente y hueco automático en el beat.");
  }
  if (!track) return null;
  const knob = Math.round(track.fx.tune * 100);
  const fxEnabled = (id: FxModule) => !track.fx.bypass?.[id] && (id !== "tune" || track.id !== "track-0");
  const toggleFx = (id: FxModule) => update(track.id, { fx: { ...track.fx, bypass: { ...track.fx.bypass, [id]: fxEnabled(id) } } });
  const style = STYLES.find((s) => s.tune === track.fx.tune)?.label ?? "Personalizado";
  const tonalChange = (change: () => void) => { manualKey.current++; change(); setOutput(null); setMp3(null); };

  async function analyzeMaster() {
    stop(); setBusy("Analizando la mezcla completa con sus efectos…");
    try {
      const out = await prepareMix();
      if (!out) { toast("Activa al menos una pista con audio."); return; }
      const result = await analyzeAudio<EqProposal>("eq", monoMix(out), out.sampleRate);
      if (mounted.current) setEqProposal({ result, tracks, mastering, key, scale, pocket });
    } catch { toast("No se pudo analizar la mezcla. Tus ajustes se conservan."); }
    finally { if (mounted.current) setBusy(""); }
  }

  const masterPanel = <div className="space-y-3 rounded-2xl border border-primary/30 bg-card p-4" aria-label="Masterización general">
    <h3 className="text-sm font-bold text-primary">EQ / MASTER · CANCIÓN COMPLETA</h3>
    <p className="text-xs text-muted-foreground">Afecta todas las pistas y se conserva al exportar. Ajustes orientativos: compara antes de publicar.</p>
    <KButton variant="soft" disabled={recording || !!busy} onClick={() => void analyzeMaster()}><Sparkles className="size-4" /> Analizar mezcla · Auto-EQ</KButton>
    <p className="text-[10px] text-muted-foreground">Analiza el audio mezclado con sus efectos y propone solo EQ general. Tú decides si aplicarlo.</p>
    <label className="block text-xs">Estilo de masterización<StudioSelect label="Estilo de masterización" value={mastering.style} disabled={recording || !!busy} onChange={(style) => changeMaster({ ...mastering, style: style as MasterSettings["style"] })} options={MASTER_STYLES.map((s) => ({ value: s.id, label: s.name }))} /></label>
    {(["low", "mid", "high"] as const).map((band, i) => <label key={band} className="block text-xs">{["Graves", "Medios", "Agudos"][i]} general · {mastering[band]} dB<input aria-label={`${["Graves", "Medios", "Agudos"][i]} general`} type="range" min={-12} max={12} step={0.5} disabled={recording || !!busy} value={mastering[band]} onChange={(e) => changeMaster({ ...mastering, [band]: Number(e.target.value) })} className="mt-2 w-full accent-primary" /></label>)}
  </div>;
  const clipTrack = tracks.find((t) => t.id === clipMenu?.trackId);
  const clips = clipTrack ? trackClips(clipTrack) : [];
  const activeClip = clips.find((c) => c.id === clipMenu?.clipId);
  const dialogs = <>
    <Sheet open={blocker.status === "blocked"} onClose={() => blocker.reset?.()} title="¿Seguro que quieres salir?"><p className="mb-4 text-sm">Se perderán los archivos y cambios si no están guardados en la biblioteca.</p><div className="flex gap-2"><KButton variant="soft" onClick={() => blocker.reset?.()}>Seguir en el estudio</KButton><KButton variant="danger" onClick={() => { stop(); blocker.proceed?.(); }}>Salir sin guardar</KButton></div></Sheet>
    <Sheet open={notice} onClose={() => { localStorage.setItem(`krona-studio-notice-${owner}`, "1"); setNotice(false); }} title="Aviso importante">
      <div className="space-y-3 text-sm"><p className="font-bold text-primary">Tu voz, tu estilo, tus herramientas.</p><p>Cada artista sonará diferente. Explora los efectos hasta encontrar tu estilo: KRONA te da herramientas para grabar, afinar y mezclar.</p><p>La calidad también depende del micrófono, el espacio y tu teléfono. Usa audífonos con cable y desactiva con bypass los efectos que no necesitas. Muchos efectos a la vez pueden ralentizar algunos teléfonos.</p><p>Si escuchas cortes, prueba menos efectos y exporta para comparar. No necesitas aceptar fallos ni forzar tu voz.</p><KButton className="w-full" onClick={() => { localStorage.setItem(`krona-studio-notice-${owner}`, "1"); setNotice(false); }}>Entendido · Entrar al estudio</KButton></div>
    </Sheet>
    <StudioMicSetup open={micAsk && !notice} first onClose={() => setMicAsk(false)} />
    <Sheet open={eqProposal !== null} onClose={() => setEqProposal(null)} title="Auto-EQ · Mezcla completa">
      {eqProposal && <div className="space-y-3 text-sm"><p>Análisis del balance de energía del audio renderizado, incluidos efectos y master. Es orientativo, no compara con una canción profesional.</p><p>{eqProposal.result.silent ? "No hay señal suficiente para proponer cambios." : "Ajuste propuesto sobre tu EQ actual:"}</p><p className="text-primary">Graves {eqProposal.result.low} dB · Medios {eqProposal.result.mid} dB · Agudos {eqProposal.result.high} dB</p><p>Solo cambia el EQ general; conserva el estilo de masterización y los efectos.</p><div className="flex gap-2"><KButton disabled={eqProposal.result.silent} onClick={() => {
        if (eqProposal.tracks !== tracks || eqProposal.mastering !== mastering || eqProposal.key !== key || eqProposal.scale !== scale || eqProposal.pocket !== pocket) { toast("La mezcla cambió. Analízala de nuevo antes de aplicar."); setEqProposal(null); return; }
        const clamp = (v: number) => Math.max(-12, Math.min(12, v));
        changeMaster({ ...mastering, low: clamp(mastering.low + eqProposal.result.low), mid: clamp(mastering.mid + eqProposal.result.mid), high: clamp(mastering.high + eqProposal.result.high) }); setEqProposal(null);
      }}>Aplicar mejora</KButton><KButton variant="ghost" onClick={() => setEqProposal(null)}>Rechazar</KButton></div></div>}
    </Sheet>
    <Sheet open={mixIdeas !== null} onClose={() => setMixIdeas(null)} title="Sugerencias de mezcla">
      <div className="space-y-3 text-sm"><p className="text-xs text-muted-foreground">Revisión sencilla de niveles y espacio de tus pistas. Es orientativa: nada cambia hasta que lo aceptes, y puedes deshacer.</p>
        {mixIdeas?.length ? mixIdeas.map((idea) => <div key={idea.id} className="space-y-2 rounded-xl border border-border bg-background p-3"><p>{idea.text}</p><div className="flex gap-2"><KButton aria-label={`Aplicar: ${idea.text}`} onClick={() => {
          const target = tracks.find((t) => t.id === idea.trackId);
          if (target) update(target.id, { ...(idea.gain !== undefined ? { gain: Math.max(0, Math.min(1.5, idea.gain)) } : {}), ...(idea.fx ? { fx: { ...target.fx, ...idea.fx } } : {}) });
          setMixIdeas((list) => list?.filter((i) => i.id !== idea.id) ?? null);
        }}>Aplicar</KButton><KButton variant="ghost" aria-label={`Rechazar: ${idea.text}`} onClick={() => setMixIdeas((list) => list?.filter((i) => i.id !== idea.id) ?? null)}>Rechazar</KButton></div></div>) : <p>No hay nada que proponer ahora: los niveles tienen margen y el eco no se amontona con la sala.</p>}</div>
    </Sheet>
    <Sheet open={!!clipMenu} onClose={() => setClipMenu(null)} title={`Editar audio · ${clipTrack?.name ?? ""}`}>
      <p className="mb-3 text-xs text-muted-foreground">Selecciona un fragmento. Dividir usa la posición del reloj del estudio.</p>
      <div className="mb-3 flex flex-wrap gap-2">{clips.map((c, i) => <KButton key={c.id} variant={activeClip?.id === c.id ? "primary" : "soft"} onClick={() => setClipMenu({ trackId: clipTrack!.id, clipId: c.id })}>Fragmento {i + 1} · {fmt(c.start)}</KButton>)}</div>
      {activeClip && clipTrack && <div className="space-y-3"><div className="grid grid-cols-2 gap-2"><KButton onClick={() => { const parts = splitClip(activeClip, playing ? playPosition.current : cursor, [crypto.randomUUID(), crypto.randomUUID()]); if (!parts) { toast("Sitúa el reloj dentro del fragmento para dividirlo."); return; } editClips(clipTrack.id, clips.flatMap((c) => c.id === activeClip.id ? parts : [c])); setClipMenu({ trackId: clipTrack.id, clipId: parts[0].id }); }}>Dividir en el cursor</KButton><KButton variant="soft" onClick={() => { const copy = { ...activeClip, id: crypto.randomUUID(), start: Math.max(...clips.map(clipEnd)) }; editClips(clipTrack.id, [...clips, copy]); setClipMenu({ trackId: clipTrack.id, clipId: copy.id }); }}>Duplicar fragmento</KButton><KButton variant="soft" onClick={() => editClips(clipTrack.id, clips.map((c) => c.id === activeClip.id ? { ...c, mute: !c.mute } : c))}>{activeClip.mute ? "Activar fragmento" : "Silenciar fragmento"}</KButton><KButton variant="danger" onClick={() => { editClips(clipTrack.id, clips.filter((c) => c.id !== activeClip.id)); setClipMenu(null); }}>Borrar fragmento</KButton></div><Knob label="Ganancia del fragmento" caption="Ganancia" min={-12} max={12} step={0.5} value={clipDb(activeClip)} display={`${clipDb(activeClip)} dB`} onChange={(db) => editClips(clipTrack.id, clips.map((c) => c.id === activeClip.id ? withClipDb(c, db) : c))} /></div>}
    </Sheet>
    <Sheet open={presetDialog} onClose={() => setPresetDialog(false)} title="Guardar preset"><div className="space-y-4"><p className="text-sm text-muted-foreground">Guarda los efectos de esta pista y su tonalidad.</p><input aria-label="Nombre del preset" value={presetName} maxLength={80} onChange={(e) => setPresetName(e.target.value)} className="w-full rounded-xl border border-border bg-background p-3" /><KButton className="w-full" onClick={() => void savePreset()}>Guardar mi preset</KButton></div></Sheet>
    <Sheet open={!!deletePreset} onClose={() => setDeletePreset(null)} title="Eliminar preset"><p className="mb-4 text-sm">¿Eliminar “{deletePreset?.name}”?</p><KButton variant="danger" className="w-full" onClick={() => { if (deletePreset) void deletePersonalPreset(deletePreset.id).then(async () => { setPresets(await listPersonalPresets(owner)); setDeletePreset(null); }).catch(() => toast("No se pudo eliminar el preset.")); }}>Eliminar definitivamente</KButton></Sheet>
  </>;
  if (libraryOpen) return <div className="h-full space-y-4 overflow-y-auto p-4 pb-8">{dialogs}
    <KButton variant="ghost" onClick={() => setLibraryOpen(false)}><ArrowLeft className="size-4" /> Volver al estudio</KButton>
    <h2 className="font-display text-2xl font-bold">Mi biblioteca</h2>
    <StudioLibrary onOpen={(song) => void loadSong(song)} />
  </div>;
  if (view === "export") return <div className="flex h-full flex-col gap-5 overflow-y-auto px-5 py-4 pb-8 [&>*]:shrink-0">
    {dialogs}
    <KButton variant="ghost" className="self-start" disabled={!!busy} onClick={() => setView("studio")}><ArrowLeft className="size-4" /> Volver al estudio</KButton>
    <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; if (cover) URL.revokeObjectURL(cover.url); setCover({ file: f, url: URL.createObjectURL(f) }); }} />
    <div className="relative mx-auto flex aspect-square w-full max-w-72 flex-col justify-end overflow-hidden rounded-3xl border border-primary/40 bg-card p-6">
      {cover && <img src={cover.url} alt="Portada del tema" className="absolute inset-0 size-full object-cover" />}
      {!cover && [1, 2, 3].map((n) => <div key={n} className="absolute left-1/2 top-1/2 rounded-full border border-primary/30" style={{ width: `${n * 28}%`, height: `${n * 28}%`, transform: "translate(-50%, -60%)" }} />)}
      {!cover && <><p className="relative font-display text-3xl font-bold uppercase text-primary">{title || "Mi tema"}</p><p className="relative text-xs tracking-widest text-muted-foreground">KRONA · STUDIO MIX</p></>}
    </div>
    <KButton variant="soft" className="mx-auto h-9 rounded-full px-4 text-xs" onClick={() => coverInput.current?.click()}><ImagePlus className="size-4" /> {cover ? "Cambiar portada" : "Subir portada"}</KButton>
    <input aria-label="Nombre de la canción" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl bg-card p-3 text-center text-xl font-bold" />
    <p className="text-center text-xs text-primary">Master: {MASTER_STYLES.find((s) => s.id === mastering.style)?.name} · cambia el estilo en EQ / Master y vuelve a exportar.</p>
    <p className="text-center text-sm text-muted-foreground">WAV estéreo · {output ? fmt(output.duration) : "Preparando audio"}</p>
    <div role="status" className="rounded-2xl border border-primary/30 bg-primary/10 p-4 text-center text-sm font-semibold text-primary">{busy || (output ? "Mezcla lista ✓ 100%" : "Sin mezcla")}</div>
    <KButton disabled={!output || !!busy} onClick={launch}><Rocket className="size-5" /> Lanzar tema →</KButton>
    <KButton variant="soft" disabled={!output || !!busy} onClick={download}><Download className="size-4" /> Descargar WAV</KButton>
    <KButton variant="soft" disabled={!mp3 || !!busy} onClick={() => mp3 && void saveAudio(mp3, audioName(title, "mp3"))}>Descargar MP3</KButton>
    <section aria-label="Crear video" className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div><p className="text-sm font-bold">Crear video</p><p className="text-xs text-muted-foreground">Tu portada con ondas de sonido al ritmo. Tarda lo mismo que dura el tema: deja la pantalla abierta.</p></div>
      <div className="grid grid-cols-3 gap-2">{VIDEO_FORMATS.map((f) => <KButton key={f.id} variant="soft" className="h-auto flex-col gap-0.5 px-1 py-2 text-xs" disabled={!output || !!busy} onClick={() => void makeVideo(f)}><span>{f.label}</span><span className="text-[10px] font-normal text-muted-foreground">{f.hint}</span></KButton>)}</div>
      {videoBusy && <KButton variant="ghost" className="w-full" onClick={() => videoAbort.current?.abort()}>Cancelar video</KButton>}
    </section>
    <KButton disabled={!output || !mp3 || !!busy || !title.trim()} onClick={() => void saveMix()}>Guardar en biblioteca</KButton>
    <KButton variant="ghost" disabled={!!busy} onClick={() => setLibraryOpen(true)}>Mi biblioteca ({library.length})</KButton>
    <p className="text-center text-xs text-muted-foreground">Podrás revisar título y portada antes de publicar. La Liga requiere una inscripción activa y un tema nuevo.</p>
  </div>;

  return <div ref={liveSurface} className="flex h-full flex-col">{dialogs}<div className="min-h-0 flex-1 overflow-y-auto pb-4">
    <header className="space-y-3 px-3 pt-2 pb-3">
      <div className="flex flex-wrap gap-2"><KButton variant="soft" className="h-8 rounded-full px-3 text-xs" disabled={!!busy || recording} onClick={() => setLibraryOpen(true)}>Mi biblioteca ({library.length})</KButton><KButton className="h-8 rounded-full px-3 text-xs" disabled={!!busy || recording} onClick={() => void saveProject()}>Guardar proyecto</KButton></div>
      {tuning && <p role="status" className="text-xs text-primary">Preparando sonido… la escucha anterior sigue sonando.</p>}
      <div className="flex items-center gap-2"><h1 className="font-display text-xl font-bold">ESTUDIO <span className="text-primary">KRONA</span></h1>
        <KButton variant="ghost" className="ml-auto size-8 rounded-full p-0" aria-label="Deshacer" disabled={!history.past.length || recording || !!busy} onClick={undo}><Undo2 className="size-4" /></KButton>
        <KButton variant="ghost" className="size-8 rounded-full p-0" aria-label="Rehacer" disabled={!history.future.length || recording || !!busy} onClick={redo}><Redo2 className="size-4" /></KButton>
        <label className="flex items-center gap-1 rounded-full border border-primary/30 bg-card px-2 py-1 text-xs"><span className="text-primary">BPM</span><input aria-label="BPM" type="number" min={40} max={220} value={bpm} disabled={playing} onChange={(e) => setBpm(Math.min(220, Math.max(40, Number(e.target.value) || 90)))} className="w-10 bg-transparent text-center font-mono outline-hidden" /></label>
      </div>
      <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><input aria-label="Título del proyecto" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="w-full bg-transparent text-lg font-bold outline-hidden" /><p className="text-[11px] text-muted-foreground">{tracks.length} pistas · {NOTE_NAMES[key]} {SCALES.find((s) => s.id === scale)?.label.toLowerCase()}</p></div>
        <KButton variant="soft" className="h-8 rounded-full px-3 text-xs" disabled={!!busy || recording} onClick={() => void exportMix()}>Exportar <ArrowUpRight className="size-3.5" /></KButton></div>
    </header>
    <StudioTimeline tracks={tracks} selected={selected} cursor={Math.min(cursor, duration)} duration={duration} disabled={recording || !!busy} bpm={bpm} onSelect={setSelected} onSeek={(s) => { setCursor(s); if (playing) void start(s); }} onChange={update} onClip={(t, at) => { const list = trackClips(t); const c = list.find((c) => at >= c.start && at <= clipEnd(c)) ?? list[0]; if (c) setClipMenu({ trackId: t.id, clipId: c.id }); }} onMove={dropClip} />
    <details className="mx-3 mt-2 text-[10px] text-muted-foreground"><summary>Sincronizar grabación · {recordCorrection} ms</summary><label>Si la voz entra tarde, aumenta la compensación. Haz una toma corta con audífonos para calibrar este teléfono.<input aria-label="Compensación adicional de grabación" type="range" min={-200} max={500} step={10} value={recordCorrection} disabled={recording || !!busy} onChange={(e) => { const value = Number(e.target.value); setRecordCorrection(value); localStorage.setItem(`krona-record-correction-${owner}`, String(value)); }} className="w-full accent-primary" /></label></details>
    <section className="mx-3 mt-3 rounded-2xl border border-border bg-card p-3" aria-label="Mezcla rápida">
      <div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-semibold tracking-widest text-muted-foreground">MEZCLA · NIVELES PRE-FX</span><span className="flex gap-1"><KButton variant="ghost" className="h-6 px-2 text-[10px]" disabled={recording || !!busy} onClick={() => setMixIdeas(suggestMix(tracks))}>Sugerencias</KButton><KButton variant="ghost" className="h-6 px-2 text-[10px]" disabled={recording || !!busy} onClick={autoMix}><Sparkles className="size-3" /> AutoMix</KButton></span></div>
      <StudioMeters tracks={tracks} selected={selected} position={playPosition} playing={playing} disabled={recording || !!busy} onSelect={setSelected} onChange={update} />
    </section>
    <section className="space-y-3 px-3 pt-4" aria-label={`Ajustes de ${track.name}`}>
      <div className="flex items-center justify-between gap-2"><div className="min-w-0"><h2 className="font-bold">{track.name} · Pista {tracks.indexOf(track) + 1}</h2><p className="truncate text-[10px] text-muted-foreground">{track.fileName || "Sin audio: graba o importa"}</p></div><KButton variant="soft" className="h-8 shrink-0 rounded-full px-3 text-xs" disabled={recording || !!busy} onClick={() => fileInput.current?.click()}><FileAudio className="size-3.5" /> Importar</KButton><input ref={fileInput} type="file" accept="audio/*" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }} /></div>
      <div className="flex border-b border-border" role="group" aria-label="Paneles de la pista">{(["fx", "eq", "mix"] as const).map((p) => <button key={p} type="button" aria-pressed={panel === p} onClick={() => setPanel(p)} className={cn("flex-1 border-b-2 py-2 text-sm font-semibold", panel === p ? "border-primary text-primary" : "border-transparent text-muted-foreground")}>{p === "fx" ? "Efectos" : p === "eq" ? "EQ / Master" : "Mezcla"}</button>)}</div>
      {track.id === "track-0" && <KButton variant={pocket ? "primary" : "soft"} aria-pressed={pocket} disabled={recording || !!busy} onClick={() => { if (playing) stop(); setPocket((v) => !v); setOutput(null); setMp3(null); }}>Hueco automático para la voz · {pocket ? "Activado" : "Desactivado"}</KButton>}
      {panel === "fx" && track.buffer && <KButton variant="soft" disabled={recording || !!busy} onClick={() => { const c = trackClips(track)[0]; if (c) setClipMenu({ trackId: track.id, clipId: c.id }); }}>Editar audio grabado</KButton>}
      {panel === "fx" && <div className="space-y-4 rounded-2xl border border-border bg-card p-3">
        <FxSection name="KRONA K-Tune" description={track.id === "track-0" ? "Beat protegido: afinación solo para voces" : "AutoPitch: el sonido KRONA, sin reiniciar la mezcla"} enabled={fxEnabled("tune") && knob > 0} disabled={recording || !!busy || track.id === "track-0"} onToggle={() => { if (!knob) update(track.id, { fx: { ...track.fx, tune: 1, bypass: { ...track.fx.bypass, tune: false } } }); else toggleFx("tune"); }} open={track.id !== "track-0"}>
        <fieldset disabled={recording || !!busy || track.id === "track-0"} className="space-y-3 disabled:opacity-50">
        <div className="flex justify-center"><Knob label="Intensidad de afinación" size={176} value={track.fx.tune} disabled={recording || !!busy || track.id === "track-0"} onChange={(v) => update(track.id, { fx: { ...track.fx, tune: v } })}><span className="text-[10px] tracking-widest text-muted-foreground">K-TUNE</span><strong className="font-display text-3xl text-primary">{knob}%</strong><span className="text-xs">{style}</span></Knob></div>
        <p className="text-center text-[10px] text-muted-foreground">Desliza la perilla hacia arriba para afinar más marcado.</p>
        <div className="flex flex-wrap justify-center gap-1">{STYLES.map((s) => <KButton key={s.label} variant={track.fx.tune === s.tune ? "primary" : "soft"} className="h-7 rounded-full px-2 text-[10px]" disabled={recording || !!busy} onClick={() => update(track.id, { fx: { ...track.fx, tune: s.tune } })}>{s.label}</KButton>)}</div>
        <div className="flex justify-center gap-2" role="group" aria-label="Octava de la voz">{[-12, 0, 12].map((pitch) => <KButton key={pitch} variant={(track.fx.pitch ?? 0) === pitch ? "primary" : "soft"} aria-pressed={(track.fx.pitch ?? 0) === pitch} onClick={() => update(track.id, { fx: { ...track.fx, pitch, bypass: { ...track.fx.bypass, tune: false } } })}>{pitch === 0 ? "Original" : pitch < 0 ? "−12 · Grave" : "+12 · Aguda"}</KButton>)}</div>
        </fieldset><LiveNotes points={points} track={track} position={playPosition} playing={playing} root={key} scale={scale} disabled={recording || !!busy} onRoot={(n) => tonalChange(() => setKey(n))} /><StudioSelect label="Escala" value={scale} disabled={recording || !!busy} onChange={(v) => tonalChange(() => setScale(v as Scale))} options={SCALES.map((s) => ({ value: s.id, label: s.label }))} />
        <KButton variant="soft" className="h-8 w-full rounded-full text-xs" disabled={detecting || recording || !!busy} onClick={() => void detectKey(tracks[0]?.buffer ?? null)}><Sparkles className="size-3.5" /> {detecting ? "Analizando beat…" : "Detectar tonalidad del beat"}</KButton>
        <p role="status" className="text-[11px] text-muted-foreground">{keyStatus}</p>
        {keyResult && <KButton variant="ghost" className="h-7 w-full text-xs text-primary" disabled={recording || !!busy} onClick={() => tonalChange(() => { setKey(keyResult.key); setScale(keyResult.scale); setKeyStatus(`Aplicada manualmente: ${keyResult.label}.`); })}>Usar {keyResult.label}</KButton>}
        <PitchGraph points={points} cursor={cursor} offset={track.offset} />
        <p className="text-[10px] text-muted-foreground">El beat no se afina. Al grabar no se monitoriza la voz afinada en directo; AutoPitch procesa la toma al reproducirla.</p></FxSection>
        <FxSection name="KRONA N-void" description="Reduce el ruido de fondo antes de afinar la voz" enabled={noiseReady && track.id !== "track-0" && fxEnabled("nvoid") && !!track.fx.nvoid} disabled={!noiseReady || track.id === "track-0" || recording || !!busy} onToggle={() => { if (!track.fx.nvoid) update(track.id, { fx: { ...track.fx, nvoid: .4, bypass: { ...track.fx.bypass, nvoid: false } } }); else toggleFx("nvoid"); }}>
          <FxGraphic kind="nvoid" amount={fxEnabled("nvoid") ? track.fx.nvoid ?? 0 : 0} />
          <div className="flex justify-center"><Knob label="Intensidad de N-void" caption="Reducción" value={track.fx.nvoid ?? 0} display={`${Math.round((track.fx.nvoid ?? 0) * 100)}%`} disabled={!noiseReady || track.id === "track-0" || recording || !!busy} onChange={(v) => update(track.id, { fx: { ...track.fx, nvoid: v } })} /></div>
          <p className="text-[10px] text-muted-foreground">{!noiseReady ? "Disponible en Android con la APK nueva que incluye N-void. En web y APK anteriores permanece desactivado." : track.id === "track-0" ? "Solo para voces; el beat permanece protegido." : "Empieza entre 30 y 50%. Ayuda con ruido constante; demasiada reducción puede quitar detalles de la voz. Se procesa al escuchar y exportar, no en el micrófono en directo."}</p>
        </FxSection>
        <FxSection name="KRONA Q3" description="EQ de pista: graves, medios y agudos" enabled={fxEnabled("eq")} disabled={recording || !!busy} onToggle={() => toggleFx("eq")}>
        <FxGraphic kind="eq" amount={0} low={fxEnabled("eq") ? track.fx.low : 0} mid={fxEnabled("eq") ? track.fx.mid : 0} high={fxEnabled("eq") ? track.fx.high : 0} /><div className="flex justify-around">{(["low", "mid", "high"] as const).map((band, i) => <Knob key={band} label={`${["Graves", "Medios", "Agudos"][i]} de la pista`} caption={["Graves", "Medios", "Agudos"][i]!} min={-12} max={12} step={0.5} display={`${track.fx[band] > 0 ? "+" : ""}${track.fx[band]} dB`} disabled={recording || !!busy} value={track.fx[band]} onChange={(v) => update(track.id, { fx: { ...track.fx, [band]: v } })} />)}</div>
        </FxSection>
        <section className="space-y-3" aria-label="Biblioteca de presets"><h3 className="text-xs font-bold text-primary">BIBLIOTECA · 21 PRESETS KRONA</h3><input aria-label="Buscar presets" placeholder="Busca un estilo o sonido…" value={presetQuery} onChange={(e) => setPresetQuery(e.target.value)} className="w-full rounded-xl border border-border bg-background p-3 text-sm" /><div className="flex flex-wrap gap-2">{PRESET_GROUPS.map((g) => <KButton key={g.id} variant={presetGroup === g.id ? "primary" : "soft"} aria-pressed={presetGroup === g.id} className="h-8 rounded-full px-3 text-xs" onClick={() => setPresetGroup(g.id)}>{g.label}</KButton>)}</div><div className="grid grid-cols-2 gap-2">{searchPresets(presetQuery, FACTORY_PRESETS.filter((p) => presetQuery.trim() || p.group === presetGroup)).map((p) => <button key={p.id} type="button" aria-pressed={track.preset === p.id} disabled={recording || !!busy || track.id === "track-0"} onClick={() => update(track.id, { preset: p.id, fx: { ...p.fx } })} className={cn("rounded-xl border p-3 text-left", track.preset === p.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-background")}><span className="block text-xs font-bold">{p.name}</span><span className="mt-1 block text-[10px] text-muted-foreground">{p.hint}</span></button>)}</div>{!searchPresets(presetQuery).length && <p className="text-xs text-muted-foreground">No se encontraron presets.</p>}<p className="text-[10px] text-muted-foreground">Presets para voces. Selecciona un canal de voz; el beat permanece protegido.</p></section>
        <div className="space-y-2 rounded-xl border border-primary/20 p-3"><h3 className="text-xs font-bold text-primary">MIS PRESETS</h3><p className="text-[10px] text-muted-foreground">Cadenas completas con tonalidad, guardadas solo en este dispositivo para tu cuenta.</p><KButton variant="soft" className="w-full" disabled={recording || !!busy} onClick={() => setPresetDialog(true)}>Guardar preset</KButton>{presets.map((p) => <div key={p.id} className="flex items-center gap-2"><KButton variant="soft" className="min-w-0 flex-1" disabled={recording || !!busy} onClick={() => { update(track.id, { fx: { ...p.fx, bypass: { ...p.fx.bypass } } }); tonalChange(() => { setKey(p.key); setScale(p.scale); }); }}><span className="truncate">{p.name}</span></KButton><KButton variant="ghost" aria-label={`Eliminar preset ${p.name}`} disabled={recording || !!busy} onClick={() => setDeletePreset(p)}>Eliminar</KButton></div>)}</div>
        {FX_KNOBS.map(([fx, name, description]) => <FxSection key={fx} name={name} description={description} enabled={fxEnabled(fx)} disabled={recording || !!busy} onToggle={() => toggleFx(fx)}>
          {fx === "comp" ? <LiveReduction position={playPosition} playing={playing && fxEnabled("comp")} read={() => chains.current.get(track.id)?.reduction() ?? 0} /> : <FxGraphic kind={fx} amount={fxEnabled(fx) ? track.fx[fx] ?? 0 : 0} time={track.fx.delayTime} feedback={track.fx.delayFeedback} />}
          <div className="flex justify-around">
            <Knob label={name} caption={fx === "delayMix" ? "Mezcla" : "Cantidad"} max={fx === "reverb" || fx === "delayMix" ? 0.8 : 1} display={`${Math.round((track.fx[fx] ?? 0) * 100)}%`} value={track.fx[fx] ?? 0} disabled={recording || !!busy} onChange={(v) => update(track.id, { fx: { ...track.fx, [fx]: v } })} />
            {fx === "delayMix" && <><Knob label="Tiempo del eco" caption="Tiempo" max={1} display={`${Math.round(track.fx.delayTime * 1000)} ms`} value={track.fx.delayTime} disabled={recording || !!busy} onChange={(v) => update(track.id, { fx: { ...track.fx, delayTime: v } })} /><Knob label="Repeticiones" caption="Repite" max={0.85} display={`${Math.round(track.fx.delayFeedback * 100)}%`} value={track.fx.delayFeedback} disabled={recording || !!busy} onChange={(v) => update(track.id, { fx: { ...track.fx, delayFeedback: v } })} /></>}
          </div>{fx === "reverb" && <div className="grid grid-cols-2 gap-3">{([
            ["reverbSize", "Tamaño de la sala", "Tamaño", 0, 1, 0.01, 0.5],
            ["reverbPre", "Pre-delay de la reverb", "Pre-delay", 0, 0.15, 0.001, 0.02],
            ["reverbCut", "Corte de graves de la reverb", "Low-cut", 40, 600, 10, 200],
            ["reverbDuck", "Ducking de la reverb", "Ducking", 0, 1, 0.01, 0],
          ] as const).map(([field, label, caption, min, max, step, fallback]) => <Knob key={field} label={label} caption={caption} min={min} max={max} step={step} value={track.fx[field] ?? fallback} display={field === "reverbPre" ? `${Math.round((track.fx[field] ?? fallback) * 1000)} ms` : field === "reverbCut" ? `${track.fx[field] ?? fallback} Hz` : `${Math.round((track.fx[field] ?? fallback) * 100)}%`} disabled={recording || !!busy} onChange={(v) => update(track.id, { fx: { ...track.fx, [field]: v } })} />)}</div>}</FxSection>)}
      </div>}
      {panel === "eq" && masterPanel}
      {panel === "mix" && <div className="space-y-4 rounded-2xl border border-border bg-card p-4"><label className="block text-xs">Volumen {Math.round(track.gain * 100)}%<input type="range" min={0} max={1.5} step={0.01} aria-label="Volumen de la pista seleccionada" value={track.gain} disabled={recording || !!busy} onChange={(e) => update(track.id, { gain: Number(e.target.value) })} className="mt-2 w-full accent-primary" /></label><label className="block text-xs">Paneo {track.pan === 0 ? "Centro" : `${Math.round(Math.abs(track.pan) * 100)}% ${track.pan < 0 ? "izquierda" : "derecha"}`}<input type="range" min={-1} max={1} step={0.05} aria-label="Paneo" value={track.pan} disabled={recording || !!busy} onChange={(e) => update(track.id, { pan: Number(e.target.value) })} className="mt-2 w-full accent-primary" /></label></div>}
      <KButton className="w-full" disabled={recording || !!busy} onClick={() => void exportMix()}><Rocket className="size-4" /> Preparar mezcla y lanzar</KButton>
    </section>
    </div>
    <footer className="shrink-0 space-y-1 border-t border-border bg-card px-3 py-2" aria-label="Controles de grabación">
      <div className="flex items-center justify-between px-1">
        <span data-studio-clock className="min-w-20 font-mono text-xl font-bold tabular-nums">{fmt(cursor)}</span>
        <KButton variant="ghost" className="size-8 rounded-full p-0" aria-label="Volver al inicio" disabled={recording || !!busy} onClick={() => { setCursor(0); if (playing) void start(0); }}><SkipBack className="size-4" /></KButton>
        <KButton variant={loop ? "primary" : "ghost"} className="size-8 rounded-full p-0" aria-label="Loop" aria-pressed={loop} disabled={recording} onClick={() => { if (playing) stop(); setLoop((l) => !l); }}><Repeat className="size-4" /></KButton>
        <button type="button" aria-label={recording ? "Detener grabación" : "Grabar"} disabled={!!busy} onClick={() => void toggleRecord()} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive text-destructive-foreground disabled:opacity-40">{recording ? <span className="size-4 rounded-sm bg-current" /> : <Circle className="size-5 fill-current" />}</button>
        <KButton className="size-10 rounded-full p-0" aria-label={playing ? "Pausa" : "Reproducir"} disabled={recording || !!busy} onClick={() => playing ? stop() : void start(cursor)}>{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</KButton>
        <KButton variant={metro ? "primary" : "ghost"} className="size-8 rounded-full p-0" aria-label="Metrónomo" aria-pressed={metro} disabled={playing} onClick={() => setMetro((m) => !m)}><Timer className="size-4" /></KButton>
      </div>
      {busy && <p role="status" className="text-center text-xs text-primary">{busy}</p>}
      {recording && <p role="status" className="text-center text-xs font-bold text-destructive">● REC · usa audífonos para evitar que el beat entre al micrófono</p>}
    </footer>
  </div>;
}
