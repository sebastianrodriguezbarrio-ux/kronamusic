import {
  AudioLines,
  Check,
  Cloud,
  CloudOff,
  Image as ImageIcon,
  Link2,
  Loader2,
  LogOut,
  Trash2,
  TriangleAlert,
  Video,
} from "lucide-react";
import { useState } from "react";

import type { MediaRole } from "@/lib/krona/cloud";
import { formatTime } from "@/lib/krona/data";
import { isPersistableUrl, mediaKindFromUrl, type MediaKind } from "@/lib/krona/rules";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

import { FieldLabel, inputClass, KButton, Sheet } from "./ui";
import { RegistrationFields } from "./RegistrationFields";
import { LegalConsent } from "./LegalConsent";
import { emptyLegalChoices, legalChoiceError } from "@/lib/krona/legal";
import { ApkDownloadLink } from "./AndroidUpdate";

const KIND_LABEL: Record<MediaKind, string> = { image: "Foto", audio: "Audio", video: "Video" };
const KIND_ICON = { image: ImageIcon, audio: AudioLines, video: Video };

/* ---------- Preview ---------- */

export function MediaPreview({
  kind,
  url,
  className,
}: {
  kind: MediaKind;
  url: string;
  className?: string | undefined;
}) {
  if (kind === "image")
    return (
      <img
        src={url}
        alt="Vista previa"
        className={cn("w-full rounded-xl object-cover", className ?? "h-32")}
      />
    );
  if (kind === "video")
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className={cn("w-full rounded-xl bg-scrim", className ?? "h-40")}
      />
    );
  return <audio src={url} controls preload="metadata" className={cn("w-full", className)} />;
}

/* ---------- URL field with "Probar" ---------- */

export interface UrlTest {
  ok: boolean;
  duration?: number | undefined;
}

/** Loads the link in the browser to check it really is a playable photo/audio/video. */
export function testMediaUrl(kind: MediaKind, url: string): Promise<UrlTest> {
  return new Promise((resolve) => {
    if (!isPersistableUrl(url)) return resolve({ ok: false });
    const done = (r: UrlTest) => {
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => resolve({ ok: false }), 12_000);
    if (kind === "image") {
      const img = new Image();
      img.onload = () => done({ ok: true });
      img.onerror = () => done({ ok: false });
      img.src = url.trim();
      return;
    }
    const el = kind === "video" ? document.createElement("video") : new Audio();
    el.preload = "metadata";
    el.onloadedmetadata = () =>
      done({ ok: true, duration: Number.isFinite(el.duration) ? el.duration : undefined });
    el.onerror = () => done({ ok: false });
    el.src = url.trim();
  });
}

export function UrlField({
  label,
  kind,
  value,
  onChange,
  onTested,
  placeholder,
  showPreview = true,
}: {
  label: string;
  kind: MediaKind;
  value: string;
  onChange: (v: string) => void;
  onTested?: (r: UrlTest) => void;
  placeholder?: string;
  showPreview?: boolean;
}) {
  const [state, setState] = useState<"idle" | "testing" | "ok" | "error">("idle");
  const [duration, setDuration] = useState<number | undefined>();

  async function run() {
    setState("testing");
    const r = await testMediaUrl(kind, value);
    setState(r.ok ? "ok" : "error");
    setDuration(r.duration);
    onTested?.(r);
  }

  return (
    <div className="space-y-2">
      <FieldLabel>{label}</FieldLabel>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Link2 className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            className={cn(inputClass, "pl-9")}
            type="url"
            inputMode="url"
            aria-label={label}
            placeholder={placeholder ?? "https://…"}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setState("idle");
            }}
          />
        </div>
        <KButton
          variant="outline"
          className="h-11 shrink-0 px-3"
          disabled={!value.trim() || state === "testing"}
          onClick={run}
        >
          {state === "testing" ? <Loader2 className="size-4 animate-spin" /> : "Probar"}
        </KButton>
      </div>
      {state === "ok" && (
        <p className="flex items-center gap-1 text-[11px] font-bold text-primary">
          <Check className="size-3.5" /> {KIND_LABEL[kind]} lista
          {duration ? ` · ${formatTime(duration)}` : ""}
        </p>
      )}
      {state === "error" && (
        <p className="flex items-center gap-1 text-[11px] font-bold text-hot">
          <TriangleAlert className="size-3.5" />
          {isPersistableUrl(value)
            ? `No se pudo abrir como ${KIND_LABEL[kind].toLowerCase()}. Usa un enlace directo al archivo.`
            : "El enlace debe empezar por https://"}
        </p>
      )}
      {showPreview && state === "ok" && <MediaPreview kind={kind} url={value.trim()} />}
    </div>
  );
}

/* ---------- Account ---------- */

export function AccountCard() {
  const { user, authReady, setAuthOpen, signOut } = useKrona();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          user ? "bg-primary/15 text-primary" : "bg-elevated text-muted-foreground",
        )}
      >
        {user ? <Cloud className="size-5" /> : <CloudOff className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">
          {!authReady ? "Conectando…" : user ? "Guardado en la nube" : "Sin sesión"}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {user ? user.email : "Inicia sesión para guardar perfil, temas y enlaces"}
        </p>
      </div>
      {user ? (
        <KButton variant="soft" size="iconSm" aria-label="Cerrar sesión" onClick={signOut}>
          <LogOut className="size-4" />
        </KButton>
      ) : (
        <KButton size="sm" disabled={!authReady} onClick={() => setAuthOpen(true)}>
          Entrar
        </KButton>
      )}
    </div>
  );
}

export function AuthSheet() {
  const { authOpen, setAuthOpen, signIn, signUp } = useKrona();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [legalChoices, setLegalChoices] = useState(emptyLegalChoices);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim() || !password) {
      setError("Escribe tu correo y contraseña");
      return;
    }
    if (tab === "up") {
      const consentError = legalChoiceError(legalChoices);
      if (consentError) return setError(consentError);
    }
    setBusy(true);
    setError(null);
    const err =
      tab === "in"
        ? await signIn(email, password)
        : await signUp(email, password, name, bio, avatar, legalChoices);
    setBusy(false);
    if (err) setError(err);
    else {
      setPassword("");
      setAuthOpen(false);
    }
  }

  return (
    <Sheet
      open={authOpen}
      onClose={() => setAuthOpen(false)}
      title={tab === "in" ? "Iniciar sesión" : "Crear cuenta"}
      footer={
        <KButton size="lg" className="w-full" disabled={busy} onClick={submit}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {tab === "in" ? "Entrar" : "Crear cuenta"}
        </KButton>
      }
    >
      <form
        className="space-y-4 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid grid-cols-2 rounded-full bg-elevated p-1 text-sm font-bold">
          {(
            [
              ["in", "Entrar"],
              ["up", "Crear cuenta"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setLegalChoices(emptyLegalChoices());
                setError(null);
              }}
              className={cn(
                "h-9 rounded-full transition-colors",
                tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {l}
            </button>
          ))}
        </div>
        {tab === "up" && (
          <RegistrationFields
            name={name}
            bio={bio}
            avatar={avatar}
            onName={setName}
            onBio={setBio}
            onAvatar={setAvatar}
          />
        )}
        <label className="block">
          <FieldLabel>Correo</FieldLabel>
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          <FieldLabel>Contraseña</FieldLabel>
          <input
            className={inputClass}
            type="password"
            autoComplete={tab === "in" ? "current-password" : "new-password"}
            placeholder="Mínimo 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {tab === "up" && <LegalConsent value={legalChoices} onChange={setLegalChoices} />}
        {error && (
          <p className="rounded-xl border border-hot/40 bg-hot/10 p-3 text-xs font-semibold text-hot">
            {error}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          Tu perfil, tus temas y tus enlaces de fotos, audios y videos se guardan en tu cuenta.
        </p>
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}

/** Full-screen sign in shown before entering the app. */
export function LoginScreen() {
  const { signIn, signUp, authReady } = useKrona();
  const [tab, setTab] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legalChoices, setLegalChoices] = useState(emptyLegalChoices);

  async function submit() {
    if (!email.trim() || !password) return setError("Escribe tu correo y contraseña");
    if (tab === "up" && !name.trim()) return setError("Escribe tu nombre artístico");
    if (tab === "up") {
      const consentError = legalChoiceError(legalChoices);
      if (consentError) return setError(consentError);
    }
    setBusy(true);
    setError(null);
    const err =
      tab === "in"
        ? await signIn(email, password)
        : await signUp(email, password, name, bio, avatar, legalChoices);
    setBusy(false);
    if (err) setError(err);
  }

  if (!authReady)
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );

  return (
    <div className="no-scrollbar flex h-full flex-col justify-center overflow-y-auto px-6 py-10">
      <p className="text-center font-display text-4xl font-black tracking-tight">
        KRO<span className="text-primary text-glow">NA</span>
      </p>
      <p className="mt-2 text-center text-sm text-muted-foreground">
        {tab === "in" ? "Inicia sesión para entrar" : "Crea tu cuenta de artista"}
      </p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid grid-cols-2 rounded-full bg-elevated p-1 text-sm font-bold">
          {(
            [
              ["in", "Entrar"],
              ["up", "Crear cuenta"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setLegalChoices(emptyLegalChoices());
                setError(null);
              }}
              className={cn(
                "h-9 rounded-full transition-colors",
                tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {l}
            </button>
          ))}
        </div>
        {tab === "up" && (
          <RegistrationFields
            name={name}
            bio={bio}
            avatar={avatar}
            onName={setName}
            onBio={setBio}
            onAvatar={setAvatar}
          />
        )}
        <label className="block">
          <FieldLabel>Correo</FieldLabel>
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          <FieldLabel>Contraseña</FieldLabel>
          <input
            className={inputClass}
            type="password"
            autoComplete={tab === "in" ? "current-password" : "new-password"}
            placeholder="Mínimo 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="rounded-xl border border-hot/40 bg-hot/10 p-3 text-xs font-semibold text-hot">
            {error}
          </p>
        )}
        {tab === "up" && <LegalConsent value={legalChoices} onChange={setLegalChoices} />}
        <KButton type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {tab === "in" ? "Entrar" : "Crear cuenta"}
        </KButton>
      </form>
      <div className="mt-4 flex flex-col gap-3"><ApkDownloadLink /><div className="flex justify-center gap-4 text-xs text-muted-foreground"><a href="/terminos" className="underline">Términos</a><a href="/privacidad" className="underline">Privacidad</a><a href="/eliminar-cuenta" className="underline">Eliminar cuenta</a></div></div>
    </div>
  );
}

/* ---------- Media library ---------- */

const ROLES: { value: MediaRole; label: string; kinds: MediaKind[] }[] = [
  { value: "avatar", label: "Foto de perfil", kinds: ["image"] },
  { value: "banner", label: "Banner", kinds: ["image"] },
  { value: "cover", label: "Portada", kinds: ["image"] },
  { value: "audio", label: "Tema", kinds: ["audio"] },
  { value: "video", label: "Video", kinds: ["video"] },
  { value: "otro", label: "Otro", kinds: ["image", "audio", "video"] },
];

export function MediaLibrary() {
  const { user, myMedia, saveMediaLink, removeMediaLink, setAuthOpen, profile, updateProfile } =
    useKrona();
  const [kind, setKind] = useState<MediaKind>("image");
  const [role, setRole] = useState<MediaRole>("cover");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const roles = ROLES.filter((r) => r.kinds.includes(kind));

  function onUrl(v: string) {
    setUrl(v);
    const guess = mediaKindFromUrl(v);
    if (guess && guess !== kind) {
      setKind(guess);
      setRole(ROLES.find((r) => r.kinds[0] === guess && r.kinds.length === 1)?.value ?? "otro");
    }
  }

  async function save() {
    setSaving(true);
    const ok = await saveMediaLink({
      kind,
      role,
      url,
      title: title.trim() || ROLES.find((r) => r.value === role)!.label,
    });
    setSaving(false);
    if (!ok) return;
    if (role === "avatar") updateProfile({ ...profile, avatar: url.trim() });
    if (role === "banner") updateProfile({ ...profile, banner: url.trim() });
    setUrl("");
    setTitle("");
    setFormKey((k) => k + 1);
  }

  if (!user)
    return (
      <div className="rounded-2xl border border-dashed border-border-strong bg-card p-4 text-center">
        <Cloud className="mx-auto size-6 text-primary" />
        <p className="mt-2 text-sm font-bold">Guarda tus fotos, audios y videos por enlace</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Inicia sesión para guardar enlaces y verlos en cualquier dispositivo.
        </p>
        <KButton size="sm" className="mt-3" onClick={() => setAuthOpen(true)}>
          Iniciar sesión
        </KButton>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-border bg-card p-3">
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(KIND_LABEL) as MediaKind[]).map((k) => {
            const Icon = KIND_ICON[k];
            return (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setRole(ROLES.find((r) => r.kinds.includes(k))!.value);
                  setFormKey((x) => x + 1);
                }}
                className={cn(
                  "pressable flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold",
                  kind === k
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-elevated text-muted-foreground",
                )}
              >
                <Icon className="size-4" /> {KIND_LABEL[k]}
              </button>
            );
          })}
        </div>
        <UrlField
          key={`${formKey}-${kind}`}
          label={`Enlace de ${KIND_LABEL[kind].toLowerCase()}`}
          kind={kind}
          value={url}
          onChange={onUrl}
        />
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <FieldLabel>Uso</FieldLabel>
            <select
              className={inputClass}
              value={role}
              onChange={(e) => setRole(e.target.value as MediaRole)}
            >
              {roles.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <FieldLabel>Título</FieldLabel>
            <input
              className={inputClass}
              placeholder="Opcional"
              value={title}
              maxLength={60}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </div>
        <KButton
          className="w-full"
          disabled={!isPersistableUrl(url) || saving}
          onClick={() => void save()}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Cloud className="size-4" />}
          Guardar enlace
        </KButton>
      </div>

      {myMedia.length === 0 ? (
        <p className="text-center text-xs text-muted-foreground">Aún no guardaste enlaces.</p>
      ) : (
        <ul className="space-y-2">
          {myMedia.map((m) => {
            const Icon = KIND_ICON[m.kind];
            return (
              <li key={m.id} className="space-y-2 rounded-2xl border border-border bg-card p-3">
                <div className="flex items-center gap-2">
                  <Icon className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{m.title}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {ROLES.find((r) => r.value === m.role)?.label} · {m.url}
                    </span>
                  </span>
                  <KButton
                    variant="soft"
                    size="iconSm"
                    aria-label={`Eliminar ${m.title}`}
                    onClick={() => void removeMediaLink(m.id)}
                  >
                    <Trash2 className="size-4" />
                  </KButton>
                </div>
                <MediaPreview
                  kind={m.kind}
                  url={m.url}
                  className={m.kind === "image" ? "h-28" : m.kind === "video" ? "h-36" : undefined}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
