import type { ReactNode } from "react";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border py-4">
      <h2 className="mb-2 text-sm font-bold text-foreground">{title}</h2>
      <div className="space-y-2 text-xs leading-6 text-muted-foreground">{children}</div>
    </section>
  );
}

/** Terms text shared by the sign-up acceptance step and the public /terminos page. */
export function TermsContent() {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold">Términos y condiciones</h1>
      <p className="mt-1 mb-4 text-xs text-muted-foreground">KRONA · Última actualización: 26 de noviembre de 2026</p>
      <Block title="1. Aceptación">
        <p>Al crear una cuenta o usar KRONA aceptas estos términos y nuestra <a href="/privacidad" className="text-primary underline">política de privacidad</a>. Si no estás de acuerdo, no uses la aplicación.</p>
      </Block>
      <Block title="2. Tu cuenta">
        <p>Eres responsable de la información de tu cuenta y de mantener tu contraseña segura. Debes tener la edad legal para usar servicios digitales en tu país.</p>
      </Block>
      <Block title="3. Tu contenido">
        <p>Solo publica música, imágenes y enlaces de los que tengas los derechos. Sigues siendo dueño de tu contenido, pero autorizas a KRONA a mostrarlo y reproducirlo dentro de la aplicación.</p>
        <p>Está prohibido subir contenido robado, ilegal, de odio, acoso, violencia explícita o spam. Podemos retirar contenido o suspender cuentas que incumplan estas reglas.</p>
      </Block>
      <Block title="4. Comunidad, duelos y clanes">
        <p>Respeta a los demás artistas. No manipules votos, likes, reproducciones ni rankings con cuentas falsas o métodos automáticos.</p>
      </Block>
      <Block title="5. Krones, anuncios y Verificado">
        <p>Los Krones son una moneda virtual sin valor monetario, no se pueden canjear por dinero y pueden ajustarse si detectamos abuso. Los anuncios recompensados tienen un límite diario.</p>
        <p>La suscripción Verificado es de pago y ofrece los beneficios indicados en la aplicación.</p>
      </Block>
      <Block title="6. Servicios externos">
        <p>KRONA puede abrir servicios como BandLab, Google Play o redes sociales, que tienen sus propios términos.</p>
      </Block>
      <Block title="7. Responsabilidad y cambios">
        <p>KRONA se ofrece tal cual y puede cambiar o interrumpirse. Podemos actualizar estos términos; seguir usando la aplicación significa que aceptas los cambios.</p>
      </Block>
      <Block title="8. Contacto">
        <p>Escríbenos a <a href="mailto:sebastianrodriguezbarrio@gmail.com" className="break-all text-primary underline">sebastianrodriguezbarrio@gmail.com</a>.</p>
      </Block>
    </div>
  );
}
