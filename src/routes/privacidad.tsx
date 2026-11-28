import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

const title = "Política de privacidad · KRONA";
const description = "Información sobre los datos de cuenta, contenido, anuncios de Google AdMob y privacidad en KRONA.";

export const Route = createFileRoute("/privacidad")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://kronamusic.app/privacidad" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://kronamusic.app/privacidad" }],
  }),
  component: PrivacyPage,
});

function Section({ title: heading, children }: { title: string; children: ReactNode }) {
  return <section className="border-t border-border py-6"><h2 className="mb-3 text-lg font-bold text-foreground">{heading}</h2><div className="space-y-3 text-sm leading-7 text-muted-foreground">{children}</div></section>;
}

function PrivacyPage() {
  return (
    <div className="stage min-h-dvh bg-background text-foreground">
      <main className="mx-auto max-w-2xl px-6 py-8 sm:px-10">
        <header className="mb-8 flex items-center justify-between border-b border-border pb-6">
          <Link to="/" className="font-display text-xl font-bold" aria-label="Volver a KRONA">KR<span className="text-primary">O</span>NA</Link>
          <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Volver</Link>
        </header>
        <ShieldCheck className="mb-4 size-8 text-primary" aria-hidden="true" />
        <h1 className="text-3xl font-bold leading-tight">Política de privacidad</h1>
        <p className="mt-3 text-sm text-muted-foreground">KRONA · Última actualización: 26 de noviembre de 2026</p>
        <p className="my-6 text-sm leading-7 text-muted-foreground">Este aviso del equipo de KRONA describe el tratamiento de datos en nuestra aplicación y en kronamusic.lovable.app. Algunos servicios externos tienen sus propias políticas y controles.</p>

        <Section title="1. Datos de cuenta y contenido">
          <p>Al registrarte proporcionas correo electrónico, contraseña, nombre de usuario y descripción; puedes añadir fotos, banner y enlaces. Appwrite gestiona la autenticación, las sesiones y el almacenamiento de perfiles y contenido.</p>
          <p>KRONA guarda los temas y sus metadatos, imágenes o enlaces multimedia que publicas, seguidores y seguidos, likes, reproducciones, comentarios, colaboraciones, membresía de clan, mensajes y eventos de duelos. También conserva preferencias, racha, saldo de Krones y el registro de anuncios recompensados.</p>
          <p>Usamos estos datos para ofrecer cuentas, reproducción musical, comunidad, rankings, duelos, recompensas y recuperación de preferencias entre sesiones.</p>
        </Section>
        <Section title="2. Visibilidad de perfiles y mensajes">
          <p>Tu nombre, usuario, descripción, imágenes, enlaces, temas, logros e interacciones sociales pueden mostrarse a otros usuarios. El directorio público de perfiles no incluye tu correo ni los datos de sesión.</p>
          <p>Los mensajes directos, chats de clan y comentarios se almacenan en Appwrite. Actualmente, la tabla de mensajes permite lectura a usuarios con sesión iniciada: aunque la pantalla filtra por conversación, no existe aislamiento técnico de mensajes privados. No envíes contraseñas, información financiera ni otros datos sensibles por estos chats.</p>
        </Section>
        <Section title="3. Publicidad de Google AdMob">
          <p>La APK de Android utiliza Google AdMob para anuncios recompensados e intersticiales. Google y sus socios pueden tratar identificadores publicitarios, dirección IP, información del dispositivo, interacciones con anuncios y datos de diagnóstico para servir publicidad, medir resultados y prevenir abuso. Según el entorno y las elecciones de consentimiento, pueden utilizar cookies u otras tecnologías similares.</p>
          <p>La aplicación solicita información de consentimiento mediante el sistema de Google y muestra el formulario cuando corresponde. Las opciones adicionales, cuando están disponibles, se abren desde «Privacidad de anuncios». También puedes revisar los controles del identificador publicitario en Android.</p>
          <p>Para conceder recompensas y aplicar el límite de anuncios, KRONA conserva el número de anuncios completados y los tiempos de la ventana de recompensa en tu cuenta y una copia local asociada a ella.</p>
          <p><a className="text-primary underline underline-offset-4" href="https://policies.google.com/privacy">Política de privacidad de Google</a> · <a className="text-primary underline underline-offset-4" href="https://policies.google.com/technologies/ads">Cómo utiliza Google la información publicitaria</a></p>
        </Section>
        <Section title="4. Almacenamiento y permisos del dispositivo">
          <p>KRONA utiliza almacenamiento local para preferencias, caché, racha y copias de registros de anuncios; las grabaciones locales existentes pueden conservarse en IndexedDB. La autenticación puede conservar información de sesión en el navegador o en la aplicación. Estos datos locales no son la misma cosa que la analítica de visitas.</p>
          <p>La APK o el navegador pueden solicitar acceso al micrófono y almacenamiento persistente. Puedes rechazarlo o revocarlo en los ajustes del dispositivo. El estudio actual abre BandLab como servicio externo; sus grabaciones y permisos se gestionan allí. Seleccionar archivos o fotografías permite procesar el contenido que eliges para publicar.</p>
          <p>Cookies: KRONA no usa cookies propias de publicidad ni de rastreo en la web. Nuestro proveedor de alojamiento establece una cookie estrictamente necesaria que garantiza que cada página que cargas proviene de la misma versión del sitio; no contiene información sobre ti y caduca en un plazo máximo de 7 días. El inicio de sesión de Appwrite puede guardar datos de sesión en el navegador o la aplicación para mantenerte conectado. En la APK, Google AdMob puede usar cookies o identificadores similares según tus elecciones de consentimiento.</p>
          <p>Borrar datos locales o desinstalar la aplicación puede eliminar grabaciones y preferencias locales, pero no elimina automáticamente tu cuenta ni el contenido guardado en Appwrite.</p>
        </Section>
        <Section title="5. Analítica de visitas de la web">
          <p>Lovable recopila estos datos para nosotros. Su <a className="text-primary underline underline-offset-4" href="https://lovable.dev/privacy">política de privacidad</a> explica cómo los trata.</p>
          <p>En la web publicada se registran las páginas visitadas, procedencia de visitas, país, navegador, sistema operativo, tipo de dispositivo, duración de la visita, velocidad de carga, errores y clics en botones y enlaces. Esta analítica no utiliza cookies, no guarda datos en el dispositivo del visitante, no conserva direcciones IP y no identifica a los visitantes.</p>
          <p>Sin un aviso web conectado a Google Consent Mode, estos datos se registran para cada visitante de la web publicada. Los datos detallados se conservan durante 90 días y los resúmenes diarios durante un año. Los controles de consentimiento de AdMob en Android son independientes de esta analítica web.</p>
        </Section>
        <Section title="6. Otros servicios externos">
          <p>Appwrite recibe los datos necesarios para gestionar cuentas y contenido. Google Fonts recibe las solicitudes de las fuentes utilizadas en la web, que pueden incluir la dirección IP y datos técnicos del navegador.</p>
          <p>Al abrir BandLab, Google Play o un canal del artista, abandonas KRONA y se aplican las políticas de ese servicio. KRONA no procesa directamente los datos de pago de una suscripción en la versión actual.</p>
          <p><a className="text-primary underline underline-offset-4" href="https://appwrite.io/privacy">Privacidad de Appwrite</a> · <a className="text-primary underline underline-offset-4" href="https://www.bandlab.com/privacy">Privacidad de BandLab</a></p>
        </Section>
        <Section title="7. Control, conservación y eliminación">
          <p>Puedes modificar los campos disponibles de tu perfil, cerrar sesión y administrar los permisos del dispositivo. La aplicación no ofrece actualmente un mecanismo automático para eliminar por completo una cuenta y todos sus datos.</p>
          <p>Para contactar con el equipo de KRONA o solicitar acceso, corrección o eliminación de tu cuenta y datos, escribe a <a className="break-all text-primary underline underline-offset-4" href="mailto:sebastianrodriguezbarrio@gmail.com">sebastianrodriguezbarrio@gmail.com</a>. Indica tu nombre de usuario y utiliza, si es posible, el correo asociado a tu cuenta. No envíes tu contraseña. La solicitud se gestiona manualmente y puede requerir verificar la titularidad de la cuenta.</p>
          <p>No se establece en este aviso un plazo de borrado para los datos de cuenta y contenido; los plazos indicados en la sección de analítica corresponden únicamente a esa herramienta.</p>
        </Section>
        <Section title="8. Cambios en este aviso">
          <p>Las actualizaciones de esta política se publicarán en esta dirección con su fecha de revisión. Revisa esta página para conocer cambios en el uso de datos o los servicios utilizados por KRONA.</p>
        </Section>
      </main>
    </div>
  );
}