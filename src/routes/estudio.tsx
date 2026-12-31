import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { KronaStudio } from "@/components/krona/KronaStudio";

export const Route = createFileRoute("/estudio")({
  head: () => ({
    meta: [
      { title: "Estudio · KRONA" },
      { name: "description", content: "Graba, mezcla y afina tu voz en el estudio multipista de KRONA." },
      { property: "og:title", content: "Estudio · KRONA" },
      { property: "og:description", content: "Graba, mezcla y lanza tu tema desde KRONA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Estudio,
});

function Estudio() {
  return (
    <div className="flex h-full flex-col pb-[max(env(safe-area-inset-bottom),3rem)] md:pb-0">
      <div className="flex shrink-0 items-center border-b border-border px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2">
        <Link
          to="/perfil"
          className="pressable flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Salir
        </Link>
      </div>
      <div className="min-h-0 flex-1">
        <KronaStudio />
      </div>
    </div>
  );
}
