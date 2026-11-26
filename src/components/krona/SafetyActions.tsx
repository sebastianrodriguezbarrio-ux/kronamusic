import { Ban, Flag, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { useKrona } from "@/lib/krona/store";
import { REPORT_REASONS, reportUrl } from "@/lib/krona/safety";
import { ME_ID } from "@/lib/krona/data";
import { KButton, Sheet, inputClass } from "./ui";

export function SafetyActions({ id, owner, label }: { id: string; owner: string; label: string }) {
  const { user, blocked, toggleBlock, safetyReady, toast } = useKrona();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  if (owner === ME_ID || owner === user?.uid) return null;
  const close = () => { setOpen(false); setReporting(false); };
  return <>
    <KButton variant="glass" size="iconSm" aria-label={`Opciones de ${label}`} onClick={() => setOpen(true)}><MoreHorizontal className="size-4" /></KButton>
    <Sheet open={open} onClose={close} title={reporting ? "Denunciar contenido" : "Seguridad"}>
      {reporting ? <div className="space-y-3 pt-2">
        <p className="text-sm font-bold">{label}</p>
        <select aria-label="Motivo de denuncia" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)}>{REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
        <textarea aria-label="Detalles de la denuncia" placeholder="Detalles (opcional)" className="w-full rounded-lg border border-input bg-elevated p-3 text-sm" rows={3} maxLength={1500} value={details} onChange={(e) => setDetails(e.target.value)} />
        <a className="block text-center text-sm font-bold text-primary" href={reportUrl({ id, owner, label }, reason, details)}>Enviar denuncia por correo</a>
        <p className="text-xs text-muted-foreground">Se abrirá tu correo. Envía el mensaje para que KRONA reciba la denuncia.</p>
      </div> : <div className="space-y-2 pt-2">
        <KButton variant="ghost" className="w-full justify-start" onClick={() => setReporting(true)}><Flag className="size-4" />Denunciar contenido</KButton>
        <KButton variant="danger" className="w-full justify-start" disabled={busy || !safetyReady} onClick={async () => { setBusy(true); const ok = await toggleBlock(owner); setBusy(false); if (ok) { toast(blocked.has(owner) ? "Usuario desbloqueado" : "Usuario bloqueado"); close(); } else toast("No se pudo guardar el bloqueo; inténtalo otra vez", "error"); }}><Ban className="size-4" />{blocked.has(owner) ? "Desbloquear usuario" : "Bloquear usuario"}</KButton>
      </div>}
    </Sheet>
  </>;
}

export function BlockedUsers() {
  const { blocked, artist } = useKrona();
  if (!blocked.size) return null;
  return <section className="space-y-2"><h3 className="text-sm font-bold">Usuarios bloqueados</h3>{[...blocked].map((id) => <div key={id} className="flex items-center justify-between gap-2"><span className="truncate text-sm">{artist(id).name}</span><SafetyActions id={id} owner={id} label={artist(id).name} /></div>)}</section>;
}