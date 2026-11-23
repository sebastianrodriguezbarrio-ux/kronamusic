import { Copy, Instagram, MessageCircle, Smartphone } from "lucide-react";

import { useKrona } from "@/lib/krona/store";

import { Sheet } from "../ui";

export function ShareSheet({ songId, onClose }: { songId: string | null; onClose: () => void }) {
  const { song, toast } = useKrona();
  const s = songId ? song(songId) : undefined;
  const options = [
    {
      label: "Copiar enlace",
      icon: Copy,
      run: async () => {
        try {
          await navigator.clipboard.writeText(`https://krona.app/t/${songId}`);
        } catch {
          /* clipboard may be blocked */
        }
        toast("Enlace copiado");
      },
    },
    { label: "WhatsApp", icon: Smartphone, run: () => toast("Compartido en WhatsApp") },
    { label: "Historias", icon: Instagram, run: () => toast("Listo para tus historias") },
    { label: "Enviar a chat", icon: MessageCircle, run: () => toast("Enviado a tu clan") },
  ];
  return (
    <Sheet open={!!songId} onClose={onClose} title={s ? `Compartir "${s.title}"` : "Compartir"}>
      <div className="grid grid-cols-4 gap-3 pt-2 pb-2">
        {options.map((o) => (
          <button
            key={o.label}
            type="button"
            onClick={() => {
              void o.run();
              onClose();
            }}
            className="pressable flex flex-col items-center gap-2"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-elevated text-primary">
              <o.icon className="size-6" />
            </span>
            <span className="text-center text-[11px] font-semibold">{o.label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
