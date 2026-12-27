import { LIGA_UPLOAD_FLAG } from "@/lib/krona/rules";
import { useNavigate } from "@tanstack/react-router";
import {
  AudioLines,
  BadgeCheck,
  Check,
  Clapperboard,
  Crown,
  ImagePlus,
  Link2,
  Lock,
  Play,
  Rocket,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import cover6 from "@/assets/cover-6.jpg";
import { formatTime, ME_ID, PLATFORMS, waveformFor, type ExternalPlatform } from "@/lib/krona/data";
import {
  BOOST_COST,
  canUpload,
  canUploadVideo,
  clampSnippetStart,
  FREE_DAILY_UPLOADS,
  showsAds,
  uploadsLeft,
  GENRES,
  isPersistableUrl,
  SNIPPET_SECONDS,
  validateUpload,
  collaborationErrors,
  type Genre,
  type UploadMode,
} from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";

import { UrlField } from "./cloud";
import { Coin, FieldLabel, genreTone, inputClass, KButton, toneSoft } from "./ui";
import type { Song } from "@/lib/krona/data";
import { DEMO_SECONDS } from "@/lib/krona/arena";
import { prepareDemo } from "@/lib/krona/demo-audio";
import { AUDIO_FILE_ACCEPT, convertAudioToMp3 } from "@/lib/krona/audio-conversion";
import { takeStudioPublication } from "@/lib/studio/session";
import { CollaborationField } from "./CollaborationField";

const MODES: { value: UploadMode; hint: string }[] = [
  { value: "Lanzamiento", hint: "Entra al feed y rankings" },
  { value: "Demo (Feedback)", hint: "Recibe críticas del público" },
  { value: "Reto / Batalla", hint: "Entra a Duelos 1v1" },
];

export function StudioExpress() {
  const {
    studioOpen,
    setStudioOpen,
    overlay,
    krones,
    addSong,
    spend,
    toast,
    verified,
    setVerifiedOpen,
    uploadQuota,
    registerUpload,
    unlockExtraUpload,
    showAd,
    artists,
    user,
    requireNetwork,
  } = useKrona();
  const navigate = useNavigate();
  const [media, setMedia] = useState<"audio" | "video">("audio");
  const [audio, setAudio] = useState<{
    name: string;
    duration: number;
    url?: string | undefined;
    file?: File | undefined;
  } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [preparing, setPreparing] = useState<"demo" | "mp3" | null>(null);
  const preparedDemo = useRef<Awaited<ReturnType<typeof prepareDemo>> | null>(null);
  const pending = useRef<Song | null>(null);
  const pendingCover = useRef<File | null>(null);
  const pendingAudio = useRef<File | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  /** Public link to the audio/video file; songs with a link are saved to the cloud. */
  const [mediaUrl, setMediaUrl] = useState("");
  const [linkDuration, setLinkDuration] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState<Genre | null>(null);
  const [mode, setMode] = useState<UploadMode>("Lanzamiento");
  const [collaboration, setCollaboration] = useState<boolean | null>(null);
  const [collaboratorIds, setCollaboratorIds] = useState<string[]>([]);
  const collaboratorsAvailable = artists.filter((a) => a.id !== ME_ID && a.id !== user?.uid);
  const [snippetStart, setSnippetStart] = useState(30);
  const [platform, setPlatform] = useState<ExternalPlatform>("BandLab");
  const [link, setLink] = useState("");
  const [beatmaker, setBeatmaker] = useState("");
  const [mix, setMix] = useState("");
  const [boost, setBoost] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const duration = audio?.duration ?? linkDuration ?? 180;
  const hasLink = isPersistableUrl(mediaUrl);
  const bars = useMemo(() => waveformFor(audio?.name ?? "demo", 64), [audio?.name]);
  const winStart = snippetStart / duration;
  const isDemo = mode === "Demo (Feedback)";
  const windowSeconds = isDemo ? DEMO_SECONDS : SNIPPET_SECONDS;
  const winWidth = Math.min(1, windowSeconds / duration);

  useEffect(() => {
    if (!studioOpen) return;
    setErrors([]);
    const draft = takeStudioPublication();
    if (draft) {
      reset();
      onAudio(draft.file, 0);
      setTitle(draft.title);
      setGenre(draft.genre);
      setMode(draft.mode);
      setSnippetStart(0);
      if (draft.cover) {
        setCover(URL.createObjectURL(draft.cover));
        setCoverFile(draft.cover);
      }
    }
  }, [studioOpen]);

  // Losing Verified while video is selected falls back to audio.
  useEffect(() => {
    if (!canUploadVideo(verified) && media === "video") {
      setMedia("audio");
      setAudio(null);
      setMediaUrl("");
    }
  }, [verified, media]);

  // Simulated upload: progress runs on a timer and the screen closes itself at 100%.
  const uploading = progress !== null;
  useEffect(() => {
    if (!uploading) return;
    const id = setInterval(() => {
      setProgress((p) => (p === null ? null : Math.min(100, p + 4)));
    }, 120);
    return () => clearInterval(id);
  }, [uploading]);

  useEffect(() => {
    if (progress !== 100 || !pending.current) return;
    const s = pending.current;
    const file = pendingCover.current;
    pending.current = null;
    pendingCover.current = null;
    const audioFile = pendingAudio.current;
    pendingAudio.current = null;
    void addSong(s, { coverFile: file, audioFile }).then((ok) => {
      setProgress(null);
      if (!ok) {
        setErrors(["No se pudo publicar. Tu tema sigue aquí para volver a intentarlo."]);
        return;
      }
      registerUpload();
      toast(`¡"${s.title}" publicado en ${s.genre}!`);
      setStudioOpen(false);
      reset();
      let liga = false;
      try { liga = sessionStorage.getItem(LIGA_UPLOAD_FLAG) === "1"; sessionStorage.removeItem(LIGA_UPLOAD_FLAG); } catch { /* none */ }
      void navigate({ to: liga ? "/liga" : "/perfil" });
    });
  }, [progress]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = uploadsLeft(uploadQuota, verified);
  const limitReached = !canUpload(uploadQuota, verified);

  function reset() {
    setMedia("audio");
    setAudio(null);
    setCover(null);
    setCoverFile(null);
    setMediaUrl("");
    setLinkDuration(null);
    setTitle("");
    setGenre(null);
    setMode("Lanzamiento");
    setCollaboration(null);
    setCollaboratorIds([]);
    setSnippetStart(30);
    setLink("");
    setBeatmaker("");
    setMix("");
    setBoost(false);
    setErrors([]);
  }

  function onAudio(file: File | undefined, initialStart?: number) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isVideo = media === "video";
    const el = isVideo ? document.createElement("video") : new Audio();
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 180;
      setAudio({ name: file.name, duration: d, url, file });
      setSnippetStart(initialStart ?? clampSnippetStart(d * 0.25, d));
    };
    el.onerror = () => {
      setAudio(null);
      setErrors(["No se pudo leer este archivo"]);
      URL.revokeObjectURL(url);
    };
    el.src = url;
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  }

  async function publish() {
    if (!requireNetwork()) return;
    const errs = validateUpload(
      { hasAudio: !!audio || hasLink, media, title, genre, mode, boost },
      krones,
      verified,
    );
    if (mode === "Lanzamiento") errs.push(...collaborationErrors(collaboration, collaboratorIds, user?.uid ?? ME_ID, collaboratorsAvailable.map((a) => a.id)));
    setErrors(errs);
    if (errs.length || !genre) return;
    preparedDemo.current = null;
    let publicationAudio = audio;
    if (isDemo) {
      if (media === "video") {
        setErrors(["Las demos son pruebas de audio de máximo 30 segundos"]);
        return;
      }
      setPreparing("demo");
      try {
        preparedDemo.current = await prepareDemo(
          audio?.file,
          hasLink ? mediaUrl.trim() : audio?.url,
          snippetStart,
        );
      } catch {
        setErrors(["No se pudo recortar la demo. Selecciona un archivo de audio del teléfono."]);
        return;
      } finally {
        setPreparing(null);
      }
    } else if (media === "audio" && audio?.file && !hasLink) {
      setPreparing("mp3");
      try {
        const mp3 = await convertAudioToMp3(audio.file);
        if (mp3 !== audio.file) {
          publicationAudio = {
            ...audio,
            name: mp3.name,
            file: mp3,
            url: URL.createObjectURL(mp3),
          };
          setAudio(publicationAudio);
          if (audio.url) URL.revokeObjectURL(audio.url);
        }
      } catch {
        setErrors([
          "No se pudo convertir este archivo a MP3. Prueba con otro WAV, FLAC, MP4 o M4A.",
        ]);
        return;
      } finally {
        setPreparing(null);
      }
    }
    if (limitReached) {
      showAd({
        kind: "interstitial",
        reason: "Subida extra",
        finishLabel: "Desbloquear y publicar",
        onDone: () => {
          unlockExtraUpload();
          startUpload(publicationAudio);
        },
      });
      return;
    }
    startUpload(publicationAudio);
  }

  function startUpload(selectedAudio: typeof audio = audio) {
    if (!genre || !requireNetwork()) return;
    if (boost && !spend(BOOST_COST, "Impulso de tema", `boost:studio:${Date.now()}`)) return;
    pending.current = {
      id: `u${Date.now()}`,
      title: title.trim(),
      artistId: ME_ID,
      ...(mode === "Lanzamiento" ? {
        collaboration: collaboration === true,
        collaborators: collaboration === true ? collaboratorsAvailable.filter((a) => collaboratorIds.includes(a.id)).map((a) => ({ id: a.id, name: a.name, handle: a.handle })) : [],
      } : {}),
      genre,
      cover: cover ?? cover6,
      likes: 0,
      comments: 0,
      shares: 0,
      plays: 0,
      duration: preparedDemo.current?.duration ?? duration,
      bpm: genre === "Reggaetón" ? 95 : genre === "R&B" ? 72 : genre === "Rap" ? 90 : 142,
      mode,
      trend: 0,
      snippetStart: isDemo ? 0 : Math.round(snippetStart),
      beatmaker: beatmaker || undefined,
      mix: mix || undefined,
      link: link ? { platform, url: link } : undefined,
      boosted: boost,
      audioUrl:
        media === "audio"
          ? (preparedDemo.current?.url ?? (hasLink ? mediaUrl.trim() : selectedAudio?.url))
          : undefined,
      videoUrl: media === "video" ? (hasLink ? mediaUrl.trim() : selectedAudio?.url) : undefined,
      createdLabel: "ahora",
    };
    pendingCover.current = coverFile;
    pendingAudio.current =
      preparedDemo.current?.file ??
      (media === "audio" && !hasLink ? (selectedAudio?.file ?? null) : null);
    setProgress(0);
  }

  if (!studioOpen || !overlay) return null;

  return createPortal(
    <div
      className="animate-sheet absolute inset-0 z-50 flex flex-col bg-background"
      role="dialog"
      aria-label="Estudio Express"
    >
      <div className="flex shrink-0 items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3">
        <KButton
          variant="soft"
          size="iconSm"
          onClick={() => setStudioOpen(false)}
          aria-label="Cerrar"
        >
          <X className="size-4" />
        </KButton>
        <h2 className="font-display text-base font-bold">
          Estudio <span className="text-primary">Express</span>
        </h2>
        <span className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
          <Coin /> {krones >= 10_000 ? `${Math.floor(krones / 1000)}K` : krones}
        </span>
      </div>

      <div className="shrink-0 px-4 pb-3">
        {verified ? (
          <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
            <BadgeCheck className="size-4" /> Verificado · subidas ilimitadas y sin anuncios
          </p>
        ) : limitReached ? (
          <div className="rounded-2xl border border-gold/40 bg-gold/10 p-3">
            <p className="text-sm font-bold text-gold">
              Usaste tus {FREE_DAILY_UPLOADS} subidas gratis de hoy
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Mira un anuncio al publicar para desbloquear una subida extra, o hazte Verificado para
              subir sin límite.
            </p>
            <button
              type="button"
              onClick={() => setVerifiedOpen(true)}
              className="mt-2 text-xs font-black text-primary"
            >
              Obtener Verificado →
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-full border border-border bg-card px-3 py-1.5 text-xs">
            <span className="font-semibold text-muted-foreground">Subidas gratis hoy</span>
            <span className="font-display font-bold text-primary">
              {left} de {FREE_DAILY_UPLOADS}
              {uploadQuota.extra ? ` +${uploadQuota.extra}` : ""}
            </span>
          </div>
        )}
      </div>

      <div className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-4 pb-6">
        {/* Audio */}
        <section>
          <FieldLabel>Tipo de subida</FieldLabel>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {(
              [
                { value: "audio", label: "Audio", icon: AudioLines },
                { value: "video", label: "Video", icon: Video },
              ] as const
            ).map((m) => {
              const locked = m.value === "video" && !canUploadVideo(verified);
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => {
                    if (locked) {
                      setVerifiedOpen(true);
                      return;
                    }
                    if (m.value !== media) {
                      setMedia(m.value);
                      setAudio(null);
                      setMediaUrl("");
                      setLinkDuration(null);
                    }
                  }}
                  className={cn(
                    "pressable flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-bold",
                    media === m.value
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground",
                  )}
                >
                  <m.icon className="size-4" /> {m.label}
                  {locked && (
                    <span className="flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-black text-primary">
                      <Lock className="size-2.5" /> VERIFICADO
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <FieldLabel required>
            {media === "video" ? "Archivo de video" : "Archivo de audio"}
          </FieldLabel>
          <input
            key={media}
            ref={audioInput}
            type="file"
            accept={media === "video" ? "video/*" : AUDIO_FILE_ACCEPT}
            className="hidden"
            aria-label={media === "video" ? "Archivo de video" : "Archivo de audio"}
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
            <span
              className={cn(
                "flex size-11 items-center justify-center rounded-xl",
                audio ? "bg-primary text-primary-foreground" : "bg-elevated text-primary",
              )}
            >
              {audio ? (
                media === "video" ? (
                  <Clapperboard className="size-5" />
                ) : (
                  <AudioLines className="size-5" />
                )
              ) : (
                <Upload className="size-5" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">
                {audio
                  ? audio.name
                  : media === "video"
                    ? "Selecciona tu video"
                    : "Selecciona tu tema"}
              </span>
              <span className="block text-xs text-muted-foreground">
                {audio
                  ? `Duración ${formatTime(audio.duration)} · Toca para cambiar`
                  : media === "video"
                    ? "MP4 o MOV · máx. 200 MB"
                    : "MP3, WAV, FLAC, M4A o MP4 · se convierte a MP3"}
              </span>
            </span>
          </button>
          <div className="mt-3">
            <UrlField
              key={media}
              label={
                media === "video" ? "O pega el enlace del video" : "O pega el enlace del audio"
              }
              kind={media}
              value={mediaUrl}
              onChange={setMediaUrl}
              onTested={(r) => {
                if (!r.ok || !r.duration) return;
                setLinkDuration(r.duration);
                setSnippetStart(clampSnippetStart(r.duration * 0.25, r.duration));
              }}
              placeholder={media === "video" ? "https://…/clip.mp4" : "https://…/tema.mp3"}
            />
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              {hasLink
                ? "Enlace de audio seleccionado."
                : "Selecciona el archivo que quieres publicar."}
            </p>
          </div>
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
                if (!f) return;
                setCover(URL.createObjectURL(f));
                setCoverFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => coverInput.current?.click()}
              className="pressable flex size-[88px] items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-strong bg-card text-muted-foreground"
              aria-label="Elegir portada"
            >
              {cover ? (
                <img src={cover} alt="Portada" className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-6" />
              )}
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
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Sin portada usamos un arte KRONA por defecto.
            </p>
          </div>
        </section>

        {/* Snippet trimmer */}
        {mode !== "Lanzamiento" && (
          <section>
            <div className="flex items-end justify-between">
              <FieldLabel>{isDemo ? "Demo de 30s" : "Fragmento para duelo"}</FieldLabel>
              <span className="mb-1.5 font-display text-xs font-bold text-primary tabular-nums">
                {formatTime(snippetStart)} –{" "}
                {formatTime(Math.min(duration, snippetStart + windowSeconds))}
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
                      className={cn(
                        "flex-1 rounded-full",
                        inWin ? "bg-primary" : "bg-foreground/20",
                      )}
                      style={{ height: `${v * 100}%` }}
                    />
                  );
                })}
              </div>
              <div
                className="pointer-events-none absolute inset-y-2 rounded-xl border-2 border-primary glow"
                style={{
                  left: `calc(0.75rem + ${winStart} * (100% - 1.5rem))`,
                  width: `calc(${winWidth} * (100% - 1.5rem))`,
                }}
              />
              <input
                type="range"
                min={0}
                max={Math.max(0, duration - windowSeconds)}
                step={1}
                value={snippetStart}
                onChange={(e) =>
                  setSnippetStart(
                    Math.min(Number(e.target.value), Math.max(0, duration - windowSeconds)),
                  )
                }
                aria-label="Inicio del snippet"
                className="mt-3 w-full accent-primary"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              {isDemo ? "30 segundos máximo" : "Fragmento de batalla"}
            </p>
          </section>
        )}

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
                  genre === g
                    ? cn("border-transparent", toneSoft[genreTone[g]], "ring-2 ring-current")
                    : "border-border bg-card text-muted-foreground",
                )}
              >
                {g}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Tu tema aparecerá en el feed y ranking de este género.
          </p>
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
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full border-2",
                    mode === m.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-strong",
                  )}
                >
                  {mode === m.value && <Check className="size-3" strokeWidth={4} />}
                </span>
              </button>
            ))}
          </div>
        </section>

        {mode === "Lanzamiento" && <CollaborationField choice={collaboration} onChoice={setCollaboration} artists={collaboratorsAvailable} selected={collaboratorIds} onSelected={setCollaboratorIds} />}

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
                  platform === p
                    ? "border-primary text-primary"
                    : "border-border text-muted-foreground",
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
            <input
              className={inputClass}
              placeholder="Ej. Toxic Beats"
              value={beatmaker}
              onChange={(e) => setBeatmaker(e.target.value)}
            />
          </label>
          <label>
            <FieldLabel>Mezcla</FieldLabel>
            <input
              className={inputClass}
              placeholder="Ej. Vela Mix"
              value={mix}
              onChange={(e) => setMix(e.target.value)}
            />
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
              <Coin className="size-3.5 text-[7px]" /> {BOOST_COST} Krones · hasta 5x más
              visibilidad
            </span>
          </span>
          <Switch
            checked={boost}
            onCheckedChange={setBoost}
            disabled={krones < BOOST_COST && !boost}
            aria-label="Impulsar tema"
          />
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
        <KButton
          size="lg"
          className="w-full"
          onClick={() => void publish()}
          disabled={uploading || preparing !== null}
        >
          {limitReached ? <Play className="size-4 fill-current" /> : <Upload className="size-4" />}
          {preparing === "demo"
            ? "Recortando demo…"
            : preparing === "mp3"
              ? "Convirtiendo a MP3…"
              : limitReached
                ? "Ver anuncio y publicar"
                : isDemo
                  ? "Publicar demo"
                  : "Publicar tema"}
          {boost && (
            <span className="flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2 py-0.5 text-xs">
              −{BOOST_COST} K
            </span>
          )}
        </KButton>
      </div>

      {uploading && (
        <div
          className="animate-fade absolute inset-0 z-10 flex flex-col justify-center gap-5 bg-background/95 px-6"
          role="status"
          aria-label="Subiendo tema"
        >
          <div className="text-center">
            <span className="glow mx-auto flex size-16 items-center justify-center rounded-2xl bg-lime-gradient text-primary-foreground">
              <Upload className="size-7 animate-bounce" />
            </span>
            <p className="mt-4 font-display text-lg font-bold">Subiendo “{title.trim()}”</p>
            <p className="text-xs text-muted-foreground">
              {media === "video" ? "Procesando video" : "Procesando audio"} · {progress}%
            </p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-150 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>
          {!showsAds(verified) && (
            <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-primary">
              <Crown className="size-4" /> Subida Verificada sin anuncios
            </p>
          )}
        </div>
      )}
    </div>,
    overlay,
  );
}
