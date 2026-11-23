import { useNavigate } from "@tanstack/react-router";
import { AudioLines, Check, ImagePlus, Link2, Rocket, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import cover6 from "@/assets/cover-6.jpg";
import { formatTime, ME_ID, PLATFORMS, waveformFor, type ExternalPlatform } from "@/lib/krona/data";
import {
  BOOST_COST,
  clampSnippetStart,
  GENRES,
  SNIPPET_SECONDS,
  validateUpload,
  type Genre,
  type UploadMode,
} from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";

import { Coin, FieldLabel, genreTone, inputClass, KButton, toneSoft } from "./ui";

const MODES: { value: UploadMode; hint: string }[] = [
  { value: "Lanzamiento", hint: "Entra al feed y rankings" },
  { value: "Demo (Feedback)", hint: "Recibe críticas del público" },
  { value: "Reto / Batalla", hint: "Entra a Duelos 1v1" },
];

export function StudioExpress() {
  const { studioOpen, setStudioOpen, overlay, krones, addSong, spend, toast } = useKrona();
  const navigate = useNavigate();
  const [audio, setAudio] = useState<{ name: string; duration: number } | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState<Genre | null>(null);
  const [mode, setMode] = useState<UploadMode>("Lanzamiento");
  const [snippetStart, setSnippetStart] = useState(30);
  const [platform, setPlatform] = useState<ExternalPlatform>("BandLab");
  const [link, setLink] = useState("");
  const [beatmaker, setBeatmaker] = useState("");
  const [mix, setMix] = useState("");
  const [boost, setBoost] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const duration = audio?.duration ?? 180;
  const bars = useMemo(() => waveformFor(audio?.name ?? "demo", 64), [audio?.name]);
  const winStart = snippetStart / duration;
  const winWidth = Math.min(1, SNIPPET_SECONDS / duration);

  useEffect(() => {
    if (!studioOpen) return;
    setErrors([]);
  }, [studioOpen]);

  function reset() {
    setAudio(null);
    setCover(null);
    setTitle("");
    setGenre(null);
    setMode("Lanzamiento");
    setSnippetStart(30);
    setLink("");
    setBeatmaker("");
    setMix("");
    setBoost(false);
    setErrors([]);
  }

  function onAudio(file: File | undefined) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 180;
      setAudio({ name: file.name, duration: d });
      setSnippetStart(clampSnippetStart(d * 0.25, d));
      URL.revokeObjectURL(url);
    };
    el.onerror = () => setAudio({ name: file.name, duration: 180 });
    el.src = url;
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  }

  function publish() {
    const errs = validateUpload({ hasAudio: !!audio, title, genre, mode, boost }, krones);
    setErrors(errs);
    if (errs.length || !genre) return;
    if (boost && !spend(BOOST_COST, "Impulso de tema")) return;
    addSong({
      id: `u${Date.now()}`,
      title: title.trim(),
      artistId: ME_ID,
      genre,
      cover: cover ?? cover6,
      likes: 0,
      comments: 0,
      shares: 0,
      plays: 0,
      duration: Math.round(duration),
      bpm: genre === "Reggaetón" ? 95 : genre === "R&B" ? 72 : genre === "Rap" ? 90 : 142,
      mode,
      trend: 0,
      snippetStart: Math.round(snippetStart),
      beatmaker: beatmaker || undefined,
      mix: mix || undefined,
      link: link ? { platform, url: link } : undefined,
      boosted: boost,
      createdLabel: "ahora",
    });
    toast(`¡"${title.trim()}" publicado en ${genre}!`);
    setStudioOpen(false);
    reset();
    void navigate({ to: "/perfil" });
  }

  if (!studioOpen || !overlay) return null;

  return createPortal(
    <div className="animate-sheet absolute inset-0 z-50 flex flex-col bg-background" role="dialog" aria-label="Estudio Express">
      <div className="flex shrink-0 items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3">
        <KButton variant="soft" size="iconSm" onClick={() => setStudioOpen(false)} aria-label="Cerrar">
          <X className="size-4" />
        </KButton>
        <h2 className="font-display text-base font-bold">
          Estudio <span className="text-primary">Express</span>
        </h2>
        <span className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
          <Coin /> {krones}
        </span>
      </div>

      <div className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-4 pb-6">
        {/* Audio */}
        <section>
          <FieldLabel required>Archivo de audio</FieldLabel>
          <input
            ref={audioInput}
            type="file"
            accept="audio/*"
            className="hidden"
            aria-label="Archivo de audio"
            onChange={(e) => onAudio(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => audioInput.current?.click()}
            className={cn(
              "pressable flex w-full items-center gap-3 rounded-2xl border border-dashed p-4 text-left",
              audio ? "border-primary/60 bg-primary/5" : "border-border-strong bg-card",
            )}
          >
            <span className={cn("flex size-11 items-center justify-center rounded-xl", audio ? "bg-primary text-primary-foreground" : "bg-elevated text-primary")}>
              {audio ? <AudioLines className="size-5" /> : <Upload className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{audio ? audio.name : "Selecciona tu tema"}</span>
              <span className="block text-xs text-muted-foreground">
                {audio ? `Duración ${formatTime(audio.duration)} · Toca para cambiar` : "MP3, WAV o M4A · máx. 50 MB"}
              </span>
            </span>
          </button>
        </section>

        {/* Title + cover */}
        <section className="flex gap-3">
          <div>
            <FieldLabel>Portada</FieldLabel>
            <input
              ref={coverInput}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Portada"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setCover(URL.createObjectURL(f));
              }}
            />
            <button
              type="button"
              onClick={() => coverInput.current?.click()}
              className="pressable flex size-[88px] items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-strong bg-card text-muted-foreground"
              aria-label="Elegir portada"
            >
              {cover ? <img src={cover} alt="Portada" className="size-full object-cover" /> : <ImagePlus className="size-6" />}
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <FieldLabel required>Título</FieldLabel>
            <input
              className={inputClass}
              placeholder="Ej. Calle Fría"
              value={title}
              maxLength={60}
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="mt-1.5 text-[11px] text-muted-foreground">Sin portada usamos un arte KRONA por defecto.</p>
          </div>
        </section>

        {/* Snippet trimmer */}
        <section>
          <div className="flex items-end justify-between">
            <FieldLabel>Snippet de 30s</FieldLabel>
            <span className="mb-1.5 font-display text-xs font-bold text-primary tabular-nums">
              {formatTime(snippetStart)} – {formatTime(snippetStart + SNIPPET_SECONDS)}
            </span>
          </div>
          <div className="relative rounded-2xl border border-border bg-card px-3 py-4">
            <div className="flex h-14 items-center gap-[2px]">
              {bars.map((v, i) => {
                const f = i / bars.length;
                const inWin = f >= winStart && f <= winStart + winWidth;
                return (
                  <span
                    key={i}
                    className={cn("flex-1 rounded-full", inWin ? "bg-primary" : "bg-foreground/20")}
                    style={{ height: `${v * 100}%` }}
                  />
                );
              })}
            </div>
            <div
              className="pointer-events-none absolute inset-y-2 rounded-xl border-2 border-primary glow"
              style={{ left: `calc(0.75rem + ${winStart} * (100% - 1.5rem))`, width: `calc(${winWidth} * (100% - 1.5rem))` }}
            />
            <input
              type="range"
              min={0}
              max={Math.max(0, duration - SNIPPET_SECONDS)}
              step={1}
              value={snippetStart}
              onChange={(e) => setSnippetStart(clampSnippetStart(Number(e.target.value), duration))}
              aria-label="Inicio del snippet"
              className="mt-3 w-full accent-primary"
            />
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">Arrastra para elegir la parte que suena en el feed y los duelos.</p>
        </section>

        {/* Genre */}
        <section>
          <FieldLabel required>Género musical</FieldLabel>
          <div className="grid grid-cols-5 gap-1.5">
            {GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={cn(
                  "pressable flex h-11 items-center justify-center rounded-xl border px-0.5 text-[11px] font-bold",
                  genre === g ? cn("border-transparent", toneSoft[genreTone[g]], "ring-2 ring-current") : "border-border bg-card text-muted-foreground",
                )}
              >
                {g}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">Tu tema aparecerá en el feed y ranking de este género.</p>
        </section>

        {/* Mode */}
        <section>
          <FieldLabel>Modo</FieldLabel>
          <div className="space-y-2">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setMode(m.value)}
                className={cn(
                  "pressable flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left",
                  mode === m.value ? "border-primary bg-primary/5" : "border-border bg-card",
                )}
              >
                <span>
                  <span className="block text-sm font-bold">{m.value}</span>
                  <span className="block text-xs text-muted-foreground">{m.hint}</span>
                </span>
                <span className={cn("flex size-5 items-center justify-center rounded-full border-2", mode === m.value ? "border-primary bg-primary text-primary-foreground" : "border-border-strong")}>
                  {mode === m.value && <Check className="size-3" strokeWidth={4} />}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Link */}
        <section>
          <FieldLabel>Enlace externo</FieldLabel>
          <div className="mb-2 flex gap-1.5">
            {PLATFORMS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={cn(
                  "pressable h-8 flex-1 rounded-full border text-[11px] font-bold",
                  platform === p ? "border-primary text-primary" : "border-border text-muted-foreground",
                )}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="relative">
            <Link2 className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              className={cn(inputClass, "pl-9")}
              type="url"
              inputMode="url"
              placeholder={`https://${platform.toLowerCase()}.com/tu-tema`}
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
          </div>
        </section>

        {/* Credits */}
        <section className="grid grid-cols-2 gap-3">
          <label>
            <FieldLabel>Beatmaker</FieldLabel>
            <input className={inputClass} placeholder="Ej. Toxic Beats" value={beatmaker} onChange={(e) => setBeatmaker(e.target.value)} />
          </label>
          <label>
            <FieldLabel>Mezcla</FieldLabel>
            <input className={inputClass} placeholder="Ej. Vela Mix" value={mix} onChange={(e) => setMix(e.target.value)} />
          </label>
        </section>

        {/* Boost */}
        <section
          className={cn(
            "flex items-center gap-3 rounded-2xl border p-4 transition-colors",
            boost ? "border-primary bg-primary/10" : "border-border bg-card",
          )}
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-lime-gradient text-primary-foreground">
            <Rocket className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">Impulsar tema</span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Coin className="size-3.5 text-[7px]" /> {BOOST_COST} Krones · hasta 5x más visibilidad
            </span>
          </span>
          <Switch checked={boost} onCheckedChange={setBoost} disabled={krones < BOOST_COST && !boost} aria-label="Impulsar tema" />
        </section>

        {errors.length > 0 && (
          <ul className="space-y-1 rounded-xl border border-hot/40 bg-hot/10 p-3 text-xs font-semibold text-hot">
            {errors.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <KButton size="lg" className="w-full" onClick={publish}>
          <Upload className="size-4" />
          Publicar tema
          {boost && (
            <span className="flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2 py-0.5 text-xs">
              −{BOOST_COST} K
            </span>
          )}
        </KButton>
      </div>
    </div>,
    overlay,
  );
}
