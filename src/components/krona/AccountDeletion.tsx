import { useState } from "react";
import { Mail, Trash2 } from "lucide-react";
import { useKrona } from "@/lib/krona/store";
import { mergeUserPrefs } from "@/lib/appwrite";
import { deletionEmail } from "@/lib/krona/legal";
import { KButton, kbutton } from "./ui";

export function AccountDeletion() {
  const { user, requireNetwork } = useKrona();
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!user) return null;
  async function prepare() {
    if (!user || !requireNetwork()) return;
    setBusy(true); setError("");
    try {
      await mergeUserPrefs({ deletionRequest: { requestedAt: new Date().toISOString(), status: "awaiting_email", source: "profile_settings" } }, user.uid);
      setSaved(true);
    } catch { setError("No se pudo guardar la solicitud. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3 border-t border-border pt-4">
    <h3 className="font-display text-xs font-bold text-hot">Eliminar mi cuenta</h3>
    {!confirm ? <KButton variant="danger" className="w-full" onClick={() => setConfirm(true)}><Trash2 className="size-4" />Eliminar mi cuenta</KButton> : <>
      <p className="text-xs leading-6 text-muted-foreground">La eliminación se tramita manualmente por el equipo. Incluye cuenta, perfil y contenido asociado, sujeto a obligaciones legales. Guardar esta solicitud no borra la cuenta ni avisa al equipo: debes enviar el correo.</p>
      {!saved ? <KButton variant="danger" className="w-full" disabled={busy} onClick={() => void prepare()}>Confirmar solicitud</KButton> : <>
        <p role="status" className="text-xs leading-6 text-primary">Solicitud guardada en tu cuenta. Envía el correo desde tu dirección registrada para que el equipo la reciba.</p>
        <a className={kbutton({ size: "lg" })} href={deletionEmail(user.name)}><Mail className="size-4" />Enviar solicitud por correo</a>
      </>}
      {error && <p role="alert" className="text-xs text-hot">{error}</p>}
      <KButton variant="ghost" onClick={() => setConfirm(false)}>Volver</KButton>
    </>}
  </section>;
}