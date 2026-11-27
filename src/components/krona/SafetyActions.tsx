import { Ban, Flag, MoreHorizontal, UserRoundCheck } from "lucide-react";
import { useState } from "react";
import { useKrona } from "@/lib/krona/store";
import { REPORT_REASONS, reportUrl } from "@/lib/krona/safety";
import { ME_ID } from "@/lib/krona/data";
import { KAvatar, KButton, Sheet, inputClass } from "./ui";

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
  const { blocked, artist, toggleBlock, safetyReady, toast } = useKrona();
  const [busyId, setBusyId] = useState<string | null>(null);

  const unblock = async (id: string) => {
    setBusyId(id);
    const ok = await toggleBlock(id);
    setBusyId(null);
    toast(ok ? "Cuenta desbloqueada" : "No se pudo desbloquear; inténtalo otra vez", ok ? "success" : "error");
  };

  return (
    <section className="space-y-3" aria-labelledby="blocked-accounts-title">
      <div className="flex items-center justify-between gap-3">
        <h3 id="blocked-accounts-title" className="font-display text-xs font-bold text-primary">Cuentas bloqueadas</h3>
        {blocked.size > 0 && <span className="rounded-full bg-elevated px-2 py-0.5 text-[11px] font-bold text-muted-foreground">{blocked.size}</span>}
      </div>
      <p className="text-[11px] text-muted-foreground">Sin chats, comentarios ni seguimiento entre ambos. Los temas siguen públicos.</p>
      {!blocked.size ? (
        <p className="rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground">No tienes cuentas bloqueadas.</p>
      ) : (
        <ul className="space-y-2">
          {[...blocked].map((id) => {
            const person = artist(id);
            const name = person.name === "Usuario KRONA" ? "Usuario no encontrado" : person.name;
            return (
              <li key={id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                <KAvatar artist={{ ...person, name }} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{name}</p>
                  {person.handle && <p className="truncate text-[11px] text-muted-foreground">{person.handle}</p>}
                </div>
                <KButton
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  disabled={!safetyReady || busyId !== null}
                  aria-label={`Desbloquear a ${name}`}
                  onClick={() => void unblock(id)}
                >
                  <UserRoundCheck className="size-3.5" />
                  {busyId === id ? "Desbloqueando…" : "Desbloquear"}
                </KButton>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}