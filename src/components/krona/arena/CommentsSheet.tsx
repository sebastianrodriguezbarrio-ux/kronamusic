import { SendHorizontal } from "lucide-react";
import { useState } from "react";

import { QUICK_TAGS } from "@/lib/krona/data";
import { useKrona } from "@/lib/krona/store";
import { cn } from "@/lib/utils";

import { KAvatar, KButton, Sheet, inputClass } from "../ui";
import { ProfileTap } from "../social-ui";
import { SafetyActions } from "../SafetyActions";
import { canContact } from "@/lib/krona/safety";

export function CommentsSheet({ songId, onClose }: { songId: string | null; onClose: () => void }) {
  const { comments, addComment, artist, song, interactionBlocked, safetyReady } = useKrona();
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const s = songId ? song(songId) : undefined;
  const contactAllowed = safetyReady && canContact(interactionBlocked, s?.artistId);
  const list = comments.filter((c) => c.songId === songId);

  async function submit() {
    if (busy || !contactAllowed || !songId || (!text.trim() && tags.length === 0)) return;
    setBusy(true);
    const saved = await addComment(songId, text.trim(), tags);
    setBusy(false);
    if (saved) {
      setText("");
      setTags([]);
    }
  }

  return (
    <Sheet
      open={!!songId}
      onClose={onClose}
      title={`Comentarios (${list.length})${s ? ` · ${s.title}` : ""}`}
      tall
      footer={
        contactAllowed ? <div className="space-y-2.5">
          <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
            {QUICK_TAGS.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTags((p) => (on ? p.filter((x) => x !== t) : [...p, t]))}
                  className={cn(
                    "pressable h-8 shrink-0 rounded-full border px-3 text-xs font-bold",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-strong text-foreground",
                  )}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <input
              className={inputClass}
              placeholder="Deja tu feedback…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Comentario"
            />
            <KButton
              type="submit"
              size="icon"
              className="size-11 shrink-0"
              aria-label="Enviar comentario"
              disabled={busy || (!text.trim() && tags.length === 0)}
            >
              <SendHorizontal className="size-4" />
            </KButton>
          </form>
        </div> : <p className="text-center text-sm text-muted-foreground">No puedes comentar en este tema.</p>
      }
    >
      {list.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Sé el primero en dejar feedback 🎧
        </p>
      ) : (
        <ul className="space-y-4 pt-2">
          {list.map((c) => {
            const a = artist(c.authorId);
            return (
              <li key={c.id} className="animate-fade flex gap-3">
                <ProfileTap id={a.id} label={a.name} className="self-start">
                  <KAvatar artist={a} size={36} />
                </ProfileTap>
                <div className="min-w-0 flex-1">
                  <p className="text-xs">
                    <ProfileTap id={a.id} label={a.name} className="font-bold">{a.name}</ProfileTap>
                    <span className="ml-2 text-muted-foreground">{c.time}</span>
                  </p>
                  {c.text && <p className="mt-0.5 text-sm">{c.text}</p>}
                  {c.tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {c.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <SafetyActions id={c.id} owner={c.authorId} label={`Comentario de ${a.name}`} />
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
