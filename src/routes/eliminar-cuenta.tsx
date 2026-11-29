import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { deletionEmail, PRIVACY_EMAIL } from "@/lib/krona/legal";
import { inputClass, kbutton } from "@/components/krona/ui";
const title = "Solicitar eliminación de cuenta · KRONA";
const description = "Solicita la eliminación de tu cuenta de KRONA y sus datos sin necesidad de instalar la aplicación.";
export const Route = createFileRoute("/eliminar-cuenta")({ head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary" }], links: [{ rel: "canonical", href: "https://kronamusic.app/eliminar-cuenta" }] }), component: DeletionPage });
function DeletionPage() {
  const [name, setName] = useState("");
  return <main className="min-h-dvh bg-background px-6 py-10 text-foreground"><div className="mx-auto max-w-lg space-y-6">
    <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Volver a KRONA</Link>
    <h1 className="font-display text-2xl font-bold">Eliminar cuenta de KRONA</h1>
    <p className="text-sm leading-7 text-muted-foreground">La eliminación es manual. Envía la solicitud desde el correo registrado en tu cuenta a {PRIVACY_EMAIL}. El equipo verificará tu identidad antes de tramitarla. No envíes contraseñas.</p>
    <label className="block space-y-2 text-sm"><span>Nombre de usuario</span><input className={inputClass} value={name} onChange={e => setName(e.target.value)} /></label>
    <a href={deletionEmail(name)} className={kbutton({ size: "lg" })}><Mail className="size-4" />Preparar correo de eliminación</a>
    <p className="text-sm leading-7 text-muted-foreground">Debes pulsar Enviar en tu aplicación de correo: abrir el borrador no envía la solicitud. Puedes escribir directamente al correo indicado si no tienes una aplicación de correo configurada.</p>
    <h2 className="font-bold">Datos incluidos</h2><p className="text-sm leading-7 text-muted-foreground">La solicitud comprende tu cuenta, perfil, publicaciones, archivos alojados por KRONA e interacciones asociadas que podamos eliminar. Podrían conservarse los datos exigidos por ley o necesarios para resolver reclamaciones, restringiendo su uso. Las copias o enlaces en servicios externos se gestionan con sus respectivos proveedores.</p>
    <p className="text-sm leading-7 text-muted-foreground">El equipo te comunicará los pasos y plazos aplicables. Desinstalar la APK no elimina tu cuenta ni estos datos.</p>
  </div></main>;
}