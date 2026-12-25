import type { ReactNode } from "react";
import { LEGAL_DATE, PRIVACY_EMAIL } from "@/lib/krona/legal";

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
      <p className="mt-1 mb-4 text-xs text-muted-foreground">KRONA · Última actualización: {LEGAL_DATE}</p>
      <Block title="1. Aceptación">
        <p>Al registrarte debes aceptar estos términos y confirmar por separado que has leído nuestra <a href="/privacidad" className="text-primary underline">política de privacidad</a>. Guardamos la fecha, versión y método de esas confirmaciones. La lectura de la política no constituye consentimiento general para publicidad ni para todos los tratamientos de datos.</p>
      </Block>
      <Block title="2. Tu cuenta">
        <p>Eres responsable de la información de tu cuenta y de mantener tu contraseña segura. Debes tener al menos 13 años y cumplir la edad mínima y las condiciones legales de tu país. Si se exige autorización de tus padres o tutor, debes contar con ella; una casilla no sustituye los procedimientos de autorización que la ley requiera. No se permite el acceso de menores de 13 años.</p>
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
        <p>Verificado es el plan de pago anunciado en la aplicación, con precio previsto de US$1 al mes. La versión actual no tiene una pasarela de cobro real conectada: una activación de prueba no realiza cargos ni crea una renovación de pago. Los Krones no son una forma de adquirir dinero real.</p>
      </Block>
      <Block title="6. Servicios externos">
        <p>KRONA puede abrir servicios como Google Play o las redes sociales y enlaces de los artistas, que tienen sus propios términos.</p>
      </Block>
      <Block title="7. Responsabilidad y cambios">
        <p>KRONA puede cambiar o interrumpirse. Esto no excluye garantías, responsabilidades ni derechos que la legislación aplicable no permita excluir. Publicaremos las revisiones con su fecha y notificaremos cambios relevantes, solicitando nueva aceptación cuando corresponda.</p>
      </Block>
      <Block title="8. Contacto">
        <p>Para contactar con el responsable del servicio KRONA, escribe a <a href={`mailto:${PRIVACY_EMAIL}`} className="break-all text-primary underline">{PRIVACY_EMAIL}</a>.</p>
      </Block>
      <Block title="9. Cancelaciones, desistimiento y reembolsos">
        <p>Actualmente KRONA no cobra suscripciones ni compras dentro de la aplicación. Antes de habilitar cobros se informarán precio total, moneda, impuestos aplicables, duración, renovación y procedimiento de cancelación.</p>
        <p>Si se habilitan pagos, podrás solicitar cancelaciones o reembolsos por el canal de contacto y, cuando corresponda, mediante la tienda o proveedor que procesó el pago. Se respetarán los plazos, garantías y derechos de desistimiento, retracto o reversión obligatorios de la legislación aplicable. Activar un servicio digital no elimina automáticamente esos derechos: cualquier excepción requiere los requisitos y consentimientos que exija la ley. No existe una renuncia general a reembolsos.</p>
      </Block>
      <Block title="10. Reclamaciones de derechos de autor">
        <p>Si consideras que una publicación infringe tus derechos, escribe al correo de contacto con tu identificación y medio de respuesta, descripción de la obra, enlace o identificación del contenido denunciado, prueba de titularidad o representación y una declaración de buena fe sobre la falta de autorización.</p>
        <p>Revisaremos la reclamación y podremos restringir o retirar el contenido, pedir información adicional y comunicarla al autor. El autor puede aportar licencias o responder a la reclamación. Trataremos estas solicitudes conforme a la legislación aplicable y podremos suspender a infractores reiterados. Este procedimiento no garantiza inmunidad legal ni constituye por sí solo un régimen de protección legal en todos los países.</p>
      </Block>
      <Block title="11. Usuarios internacionales y controversias">
        <p>KRONA está disponible para usuarios de distintos países. Estos términos no sustituyen las normas imperativas de privacidad, protección de menores, consumo y propiedad intelectual que resulten aplicables al servicio y a cada usuario.</p>
        <p>Puedes intentar resolver una reclamación por nuestro correo de contacto, sin que ello impida acudir a la autoridad o tribunal competente. No imponemos arbitraje obligatorio, renuncia a acciones colectivas ni pérdida de derechos irrenunciables. La ley y competencia aplicables se determinarán conforme a las reglas legales correspondientes, no por una supuesta ley mundial única.</p>
      </Block>
    </div>
  );
}
