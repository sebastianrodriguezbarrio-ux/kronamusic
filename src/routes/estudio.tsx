import { createFileRoute } from "@tanstack/react-router";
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
  return <KronaStudio />;
}
