import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { TermsContent } from "@/components/krona/terms";

const title = "Términos y condiciones · KRONA";
const description = "Reglas de uso de KRONA: cuentas, contenido, Krones, anuncios y comunidad.";

export const Route = createFileRoute("/terminos")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://kronamusic.lovable.app/terminos" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <div className="stage min-h-dvh bg-background text-foreground">
      <main className="mx-auto max-w-2xl px-6 py-8">
        <Link to="/" className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="size-4" /> Volver
        </Link>
        <TermsContent />
      </main>
    </div>
  );
}
