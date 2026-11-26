import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { KButton, ScreenTitle } from "@/components/krona/ui";
import { openBandLab } from "@/lib/studio/bandlab";

export const Route = createFileRoute("/estudio")({
  head: () => ({
    meta: [
      { title: "Estudio · BandLab · KRONA" },
      { name: "description", content: "Acceso a BandLab desde el estudio de KRONA." },
      { property: "og:title", content: "Estudio · BandLab · KRONA" },
      { property: "og:description", content: "Abre BandLab desde KRONA para crear tu música." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Estudio,
});

function Estudio() {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  async function open() {
    setOpening(true);
    setError("");
    try {
      await openBandLab();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo abrir BandLab. Inténtalo de nuevo.",
      );
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 pb-8 pt-1">
      <ScreenTitle>Estudio</ScreenTitle>
      <section
        className="flex flex-1 flex-col items-center justify-center gap-8 py-12"
        aria-label="BandLab"
      >
        <h2 className="font-display text-4xl font-bold text-foreground">BandLab</h2>
        <p className="max-w-xs text-center text-sm text-muted-foreground">
          Actualmente estamos trabajando en una interfaz cómoda y funcional. Usa el estudio de
          BandLab por los momentos.
        </p>
        <KButton size="lg" className="max-w-full" disabled={opening} onClick={() => void open()}>
          {opening ? (
            <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" />
          ) : (
            <ArrowUpRight className="size-5" />
          )}
          Abrir en BandLab
        </KButton>
        {error && (
          <p role="alert" className="max-w-full text-center text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
