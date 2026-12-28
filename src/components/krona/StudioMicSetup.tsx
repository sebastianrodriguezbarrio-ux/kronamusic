import { useEffect, useRef, useState } from "react";
import { Mic, Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { BOOST_MAX, BOOST_MIN, DEFAULT_MIC, MIC_CODE, MIC_MODES, peakOf, readMicSetup, saveMicSetup, takeGain, type MicMode } from "@/lib/studio/micSetup";
import { TAKE_RATE, beginTake, cancelTake, endTake, micChoiceReady } from "@/lib/studio/nativeTake";
import { useKrona } from "@/lib/krona/store";
import { KButton, Sheet } from "./ui";

const TEST_SECONDS = 6;
const mono = (samples: Float32Array) => ({ numberOfChannels: 1, getChannelData: () => samples });

/**
 * Studio microphone for this phone: the artist records a short test with each microphone, listens and keeps one.
 * Opens by itself the first time the studio is entered (`first`) and later from the profile's settings.
 */
export function StudioMicSetup({ open, onClose, first }: { open: boolean; onClose: () => void; first?: boolean }) {
  const { toast } = useKrona();
  const [mode, setMode] = useState<MicMode>(DEFAULT_MIC.mode);
  const [boost, setBoost] = useState(DEFAULT_MIC.boost);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [recording, setRecording] = useState<MicMode | null>(null);
  const [left, setLeft] = useState(TEST_SECONDS);
  const [playing, setPlaying] = useState<MicMode | null>(null);
  const [tests, setTests] = useState<Partial<Record<MicMode, Float32Array>>>({});
  const audio = useRef<{ ctx: AudioContext; source: AudioBufferSourceNode | null } | null>(null);
  const take = useRef<{ mode: MicMode; release: () => void; timer: number } | null>(null);
  const live = useRef(false);

  function silence() {
    const a = audio.current;
    if (a?.source) { a.source.onended = null; try { a.source.stop(); } catch { /* already stopped */ } a.source = null; }
    setPlaying(null);
  }
  function abort() {
    const t = take.current;
    if (t) { take.current = null; window.clearInterval(t.timer); t.release(); cancelTake(); }
    setRecording(null);
  }
  useEffect(() => {
    if (!open) return;
    live.current = true;
    const saved = readMicSetup() ?? DEFAULT_MIC;
    setMode(saved.mode); setBoost(saved.boost); setTests({});
    void micChoiceReady().then((ok) => { if (live.current) setSupported(ok); });
    return () => {
      live.current = false; abort(); silence();
      void audio.current?.ctx.close().catch(() => undefined); audio.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function finish() {
    const t = take.current;
    if (!t) return;
    take.current = null; window.clearInterval(t.timer); t.release();
    try {
      const { samples } = await endTake();
      if (!live.current) return;
      if (samples.length < TAKE_RATE / 4) toast("No se grabó audio. Intenta otra vez.");
      else { setTests((all) => ({ ...all, [t.mode]: samples })); setMode(t.mode); }
    } catch { if (live.current) toast("No se pudo guardar la prueba."); }
    finally { if (live.current) setRecording(null); }
  }
  async function record(id: MicMode) {
    if (recording) { if (recording === id) void finish(); return; }
    silence(); setRecording(id); setLeft(TEST_SECONDS);
    try {
      const release = await beginTake({ startMs: 0, bpm: 0, backing: false, mic: MIC_CODE[id], onError: () => void finish() });
      if (!live.current) { release(); cancelTake(); return; }
      const began = performance.now();
      const timer = window.setInterval(() => {
        const rest = TEST_SECONDS - (performance.now() - began) / 1000;
        setLeft(Math.max(0, Math.ceil(rest)));
        if (rest <= 0) void finish();
      }, 200);
      take.current = { mode: id, release, timer };
    } catch (e) {
      if (!live.current) return;
      setRecording(null);
      toast((e as { code?: string } | null)?.code === "MIC_DENIED" ? "Permite el micrófono para grabar." : "No se pudo grabar la prueba.");
    }
  }
  function listen(id: MicMode) {
    const samples = tests[id];
    if (playing === id) { silence(); return; }
    if (!samples || recording) return;
    silence();
    const a = audio.current ??= { ctx: new AudioContext(), source: null };
    void a.ctx.resume();
    const buffer = a.ctx.createBuffer(1, samples.length, TAKE_RATE);
    buffer.getChannelData(0).set(samples);
    // The test is heard at the level a real take gets, so the three are compared by tone, not by volume.
    const gain = a.ctx.createGain(), source = a.ctx.createBufferSource();
    gain.gain.value = takeGain(peakOf(mono(samples)), boost);
    source.buffer = buffer; source.connect(gain).connect(a.ctx.destination);
    source.onended = () => { if (a.source === source) { a.source = null; setPlaying(null); } };
    a.source = source; source.start(); setPlaying(id);
  }
  function level(samples: Float32Array) {
    const peak = peakOf(mono(samples));
    return peak < 0.06 ? "Entra muy baja" : peak < 0.25 ? "Entra baja" : peak > 0.97 ? "Entra saturada" : "Buen nivel";
  }
  function keep() {
    abort(); silence();
    saveMicSetup({ mode, boost });
    toast(first ? "Micrófono guardado. Puedes cambiarlo en Perfil → Configuración." : "Micrófono del estudio guardado.");
    onClose();
  }

  // Closing the first-time sheet keeps the highlighted microphone, so the question is asked only once.
  return <Sheet open={open} onClose={first ? keep : onClose} title="Micrófono del estudio" tall
    footer={<KButton size="lg" className="w-full" disabled={!!recording} onClick={keep}>{first ? "Usar este micrófono" : "Guardar"}</KButton>}>
    <div className="space-y-4 pt-1 text-sm">
      {supported === false ? <p className="rounded-2xl border border-border bg-elevated p-3 text-xs text-muted-foreground">Elegir el micrófono funciona en la app de KRONA para Android más reciente. Aquí se graba con el micrófono del navegador; la ganancia de entrada sí se aplica.</p> : <>
        <p className="text-xs text-muted-foreground">Cada teléfono capta la voz distinto. Graba una prueba corta con cada opción, escúchalas y quédate con la que mejor respete tu voz. Queda guardada en este teléfono.</p>
        <div role="radiogroup" aria-label="Micrófono" className="space-y-2">
          {MIC_MODES.map((m) => {
            const test = tests[m.id], on = mode === m.id;
            return <div key={m.id} className={cn("rounded-2xl border p-3", on ? "border-primary bg-primary/10" : "border-border bg-elevated")}>
              <button type="button" role="radio" aria-checked={on} onClick={() => setMode(m.id)} className="flex w-full items-start gap-3 text-left">
                <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-primary" : "border-muted-foreground")}>{on ? <span className="size-2.5 rounded-full bg-primary" /> : null}</span>
                <span className="min-w-0"><span className="block font-display text-sm font-bold">{m.label}</span><span className="block text-xs text-muted-foreground">{m.hint}</span></span>
              </button>
              <div className="mt-3 flex items-center gap-2">
                <KButton size="sm" variant={recording === m.id ? "danger" : "soft"} disabled={supported !== true || (!!recording && recording !== m.id)} aria-label={recording === m.id ? `Detener prueba ${m.label}` : `Grabar prueba ${m.label}`} onClick={() => void record(m.id)}>
                  {recording === m.id ? <><Square className="size-4" /> Detener · {left} s</> : <><Mic className="size-4" /> Grabar prueba</>}
                </KButton>
                <KButton size="sm" variant="soft" disabled={!test || !!recording} aria-label={playing === m.id ? `Parar ${m.label}` : `Escuchar ${m.label}`} onClick={() => listen(m.id)}>
                  {playing === m.id ? <><Square className="size-4" /> Parar</> : <><Play className="size-4" /> Escuchar</>}
                </KButton>
                {test ? <span className="ml-auto text-[11px] text-muted-foreground">{level(test)}</span> : null}
              </div>
            </div>;
          })}
        </div>
      </>}
      <label className="block rounded-2xl border border-border bg-elevated p-3 text-xs">
        <span className="flex justify-between font-bold"><span>Ganancia de entrada</span><span className="text-primary">{boost > 0 ? `+${boost}` : boost} dB</span></span>
        <input aria-label="Ganancia de entrada" type="range" min={BOOST_MIN} max={BOOST_MAX} step={1} value={boost} onChange={(e) => setBoost(Number(e.target.value))} className="mt-2 w-full accent-primary" />
        <span className="mt-1 block text-muted-foreground">Cada toma ya se nivela sola a un volumen firme sin cambiar tus graves ni tus agudos. Sube esto solo si aún la sientes baja.</span>
      </label>
    </div>
  </Sheet>;
}
