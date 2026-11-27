import { Copy, Share2, Smartphone } from "lucide-react";
import { songShareUrl } from "@/lib/krona/discovery";

import { useKrona } from "@/lib/krona/store";

import { KButton, Sheet } from "../ui";

export function ShareSheet({ songId, onClose }: { songId: string | null; onClose: () => void }) {
  const { song, toast, requireNetwork } = useKrona();
  const s = songId ? song(songId) : undefined;
  const url = songId ? songShareUrl(songId) : "";
  async function share() {
    try {
      const { Capacitor } = await import("@capacitor/core");
      if (Capacitor.isNativePlatform()) {
        const { Share } = await import("@capacitor/share");
        await Share.share({ title: s?.title ?? "KRONA", text: "Escúchalo en KRONA", url, dialogTitle: "Compartir tema" });
      } else if (navigator.share) await navigator.share({ title: s?.title ?? "KRONA", text: "Escúchalo en KRONA", url });
      else { await navigator.clipboard.writeText(url); toast("Enlace copiado"); }
    } catch (e) {
      if (!(e instanceof Error && (e.name === "AbortError" || /cancel/i.test(e.message)))) toast("No se pudo compartir", "error");
    }
  }
  const options = [
    {
      label: "Copiar enlace",
      icon: Copy,
      run: async () => {
        try {
          await navigator.clipboard.writeText(url);
          toast("Enlace copiado");
        } catch {
          toast("No se pudo copiar el enlace", "error");
        }
      },
    },
    { label: "WhatsApp", icon: Smartphone, run: () => { if (requireNetwork()) window.open(`https://wa.me/?text=${encodeURIComponent(`${s?.title ?? "Tema"} · KRONA\n${url}`)}`, "_blank", "noopener,noreferrer"); } },
    { label: "Compartir…", icon: Share2, run: share },
  ];
  return (
    <Sheet open={!!songId} onClose={onClose} title={s ? `Compartir "${s.title}"` : "Compartir"}>
      <div className="grid grid-cols-3 gap-3 pt-2 pb-2">
        {options.map((o) => (
          <KButton variant="ghost"
            key={o.label}
            type="button"
            onClick={() => {
              void o.run();
              onClose();
            }}
            className="h-auto flex-col items-center gap-2 px-0 py-2 whitespace-normal"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-elevated text-primary">
              <o.icon className="size-6" />
            </span>
            <span className="text-center text-[11px] font-semibold">{o.label}</span>
          </KButton>
        ))}
      </div>
    </Sheet>
  );
}
