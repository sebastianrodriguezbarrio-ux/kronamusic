import { useEffect, useState } from "react";
import { FolderOpen, Music2, Trash2 } from "lucide-react";
import { changeLibraryItem, listLocalSongs, type LocalSong } from "@/lib/studio/localSongs";
import { audioName, deliverAudio } from "@/lib/studio/download";
import { useKrona } from "@/lib/krona/store";
import { LibraryAudio } from "./StudioControls";
import { KButton, Sheet } from "./ui";

export function StudioLibrary({ onOpen }: { onOpen: (song: LocalSong) => void }) {
  const { user, toast } = useKrona();
  const owner = user?.uid ?? "test";
  const [items, setItems] = useState<LocalSong[]>([]);
  const [trash, setTrash] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<LocalSong | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setItems([]);
    void listLocalSongs(owner, trash).then((songs) => { if (active) setItems(songs); }).catch(() => toast("No se pudo abrir tu biblioteca.")).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [owner, trash, revision]);
  async function change(song: LocalSong, action: "trash" | "restore" | "delete") {
    setBusy(true);
    try { await changeLibraryItem(owner, song.id, action); setDeleting(null); setRevision((v) => v + 1); toast(action === "restore" ? "Archivo recuperado." : action === "trash" ? "Movido a la papelera. Puedes recuperarlo." : "Archivo eliminado definitivamente."); }
    catch { toast("No se pudo cambiar el archivo."); }
    finally { setBusy(false); }
  }
  async function download(blob: Blob, title: string, extension: "wav" | "mp3") {
    setBusy(true);
    try { toast(await deliverAudio(blob, audioName(title, extension))); }
    catch { toast("No se pudo descargar el audio."); }
    finally { setBusy(false); }
  }
  return <section aria-label="Biblioteca del estudio" className="space-y-4">
    <p className="text-xs leading-relaxed text-muted-foreground">Proyectos con sus canales y efectos, y mezclas finales. Solo en este dispositivo y para tu cuenta; borrar los datos de la app elimina la biblioteca y la papelera.</p>
    <div className="grid grid-cols-2 gap-2"><KButton variant={trash ? "soft" : "primary"} aria-pressed={!trash} onClick={() => setTrash(false)}><FolderOpen className="size-4" /> Mis archivos</KButton><KButton variant={trash ? "primary" : "soft"} aria-pressed={trash} onClick={() => setTrash(true)}><Trash2 className="size-4" /> Papelera</KButton></div>
    {loading ? <p role="status">Abriendo biblioteca…</p> : !items.length ? <p className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">{trash ? "La papelera está vacía." : "Todavía no tienes archivos. Guarda un proyecto o una mezcla desde el estudio."}</p> : items.map((song) => <article key={song.id} aria-label={song.title} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-3"><Music2 className="size-5 shrink-0 text-primary" /><div className="min-w-0"><h3 className="truncate text-sm font-bold">{song.title}</h3><p className="text-[11px] text-muted-foreground">{song.project ? `Proyecto · ${song.project.tracks.filter((t) => t.audio || t.clips?.length).length} canales usados` : "Mezcla final"} · {new Date(song.createdAt).toLocaleDateString("es")}</p></div></div>
      {!trash && song.blob.size > 0 && <LibraryAudio blob={song.blob} title={song.title} />}
      <div className="flex flex-wrap gap-2">{trash ? <><KButton disabled={busy} onClick={() => void change(song, "restore")}>Recuperar</KButton><KButton variant="ghost" disabled={busy} onClick={() => setDeleting(song)}>Eliminar definitivamente</KButton></> : <><KButton disabled={busy} onClick={() => onOpen(song)}>{song.project ? "Abrir proyecto" : "Cargar mezcla"}</KButton>{song.blob.size > 0 && <KButton variant="soft" disabled={busy} onClick={() => void download(song.blob, song.title, "wav")}>Descargar WAV</KButton>}{song.mp3 && <KButton variant="soft" disabled={busy} onClick={() => song.mp3 && void download(song.mp3, song.title, "mp3")}>Descargar MP3</KButton>}<KButton variant="ghost" disabled={busy} onClick={() => void change(song, "trash")}>Mover a papelera</KButton></>}</div>
    </article>)}
    <Sheet open={!!deleting} onClose={() => setDeleting(null)} title="Eliminar definitivamente"><p className="mb-4 text-sm">¿Eliminar «{deleting?.title}»? No podrás recuperar este archivo.</p><div className="grid grid-cols-2 gap-2"><KButton variant="soft" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</KButton><KButton variant="danger" disabled={busy} onClick={() => deleting && void change(deleting, "delete")}>Eliminar archivo</KButton></div></Sheet>
  </section>;
}