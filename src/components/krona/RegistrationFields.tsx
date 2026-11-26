import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { userHandle } from "@/lib/krona/identity";
import { FieldLabel, inputClass, KAvatar, KButton } from "./ui";

export function RegistrationFields({
  name,
  bio,
  avatar,
  onName,
  onBio,
  onAvatar,
}: {
  name: string;
  bio: string;
  avatar: File | null;
  onName: (name: string) => void;
  onBio: (bio: string) => void;
  onAvatar: (file: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | undefined>();
  useEffect(() => {
    if (!avatar) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(avatar);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatar]);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <KAvatar artist={{ name: name || "?", avatar: preview, tone: "lime" }} size={56} />
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          aria-label="Tu foto de perfil"
          onChange={(e) => onAvatar(e.target.files?.[0] ?? null)}
        />
        <KButton type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <Camera className="size-4" /> Elegir foto
        </KButton>
      </div>
      <label className="block">
        <FieldLabel>Nombre de usuario</FieldLabel>
        <input
          className={inputClass}
          value={name}
          required
          autoComplete="nickname"
          onChange={(e) => onName(e.target.value)}
        />
        <span className="mt-1 block break-all text-xs text-primary">{userHandle(name)}</span>
      </label>
      <label className="block">
        <FieldLabel>Tu descripción</FieldLabel>
        <textarea
          className={`${inputClass} min-h-24 resize-none`}
          rows={3}
          required
          value={bio}
          onChange={(e) => onBio(e.target.value)}
        />
      </label>
    </div>
  );
}
