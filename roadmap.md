# KRONA N-void
- [x] Reducción espectral de ruido en C++ antes de K-Tune, con perilla y bypass; caché por toma/intensidad y compatibilidad con trabajos antiguos.
- [x] Pruebas C++: ruido constante reducido, armónicos graves/agudos conservados, silencio, estéreo y bypass; pruebas del estudio y navegador con Android simulado y web.
- [ ] Escucha real: requiere una APK nueva y el teléfono del propietario.

# Micrófono y ganancia al grabar
- [x] Cada toma se nivela sola (hacia -6 dB, máximo +18 dB) sin filtros, más una ganancia de entrada opcional.
- [x] Motor Android (C++ y Java): micrófono Estándar por defecto, con Video y Sin filtro a elección; antes iba primero el sin filtro.
- [x] Prueba de micrófono la primera vez en el estudio y cambio desde Perfil → Configuración. 9 pruebas nuevas y navegador con Android simulado (7 comprobaciones).
- [ ] Escuchar las tres opciones en un teléfono real: requiere publicar la web y compilar la APK nueva.

# Efectos del estudio en Android
- [x] Procesadores nativos: EQ, Gate, S-Clean, CL-Tube, Wall, Heat, Radio y Echo.
- [x] Conectar escucha, mezcla de grabación y exportación; mantener K-Tune, Wide, Space y Master actuales.
- [x] 12 comprobaciones DSP Java, 78 pruebas del estudio, puente compilado con stubs y navegador: cambios sin reiniciar beat, bypass, exportación y APK antiguas.
- [ ] Escucha y rendimiento reales: requiere publicar la web, APK nueva y teléfono del propietario.

# Motor de audio en C++ (Oboe)
- [x] Grabación (base + metrónomo + micrófono) y los 8 efectos por pista escritos en C++ con Oboe; el motor en Java queda de respaldo automático.
- [x] Compilado con el NDK real para arm64, arm de 32 bits y x86_64, páginas de 16 KB; efectos idénticos a los de Java en 40 ajustes al azar; grabación simulada sin perder muestras.
- [ ] Escucha real en el teléfono: requiere compilar la APK nueva en GitHub Actions. El resumen de la compilación dice si el motor C++ quedó incluido.
- [x] K-Tune, Wide y Space pasados a C++ (K-Tune idéntico muestra por muestra al actual; Space comparado con el reverb del navegador). La pista sale preparada del motor y la pantalla solo pone volumen, paneo y master.
- [ ] Master y la reproducción de la mezcla siguen en la pantalla web.

- [x] APK descargable actualizada en la web con la compilación que trae el motor en C++ (libkrona_audio y liboboe en arm64, arm de 32 bits y x86_64); /krona.apk y /descargar entregan ese archivo, comprobado descargándolo del sitio publicado.

# Motor de audio de Android
- [x] Motor rectificado: disco por bloques, salida más estable, corte limpio si falla el micrófono, borrado completo de pistas.
- [x] Grabar en la app Android usa el motor (base + metrónomo + micrófono) con respaldo al grabador del navegador.
- [x] Compilación Java contra simulación, 5 pruebas nuevas y grabación comprobada en navegador con motor simulado.
- [ ] Escucha real en el teléfono: requiere compilar la APK nueva en GitHub Actions y publicar la web.

# Revisión actual: anuncios y grabación
- [x] Recuperación de fallos y esperas de AdMob, sin recompensas simuladas.
- [x] Recarga del anuncio nativo al volver al feed, sin solicitudes repetidas tras un fallo.
- [x] Reloj independiente, indicadores aislados, metrónomo por tramos y bordes de toma suaves.
- [x] Pruebas automáticas y grabación en navegador con cuenta/micrófono simulados.
- [ ] Escucha y anuncios reales en Android: requiere teléfono del propietario.

# Cierre del estudio
- [x] Sugerencias de mezcla con Aplicar/Rechazar en Mezcla; nada cambia sin aceptar.
- [x] Grabar sobre un canal con audio conserva el resto y solo reemplaza el tramo de la toma nueva.
- [x] Revisado en el código y con las 99 pruebas del estudio: 21 presets, Space completo, octavas K-Tune, hueco vocal igual al exportar, Voz Líder 2, menú de fragmentos, proyectos multipista con aviso al salir, rack con bypass, presets personales, menús oscuros, compensación de grabación, aviso inicial, Auto-EQ, intersticial al exportar y pestaña Estudio del perfil con papelera.
- [x] Navegador con motor Android simulado: dos tomas en el mismo canal, sugerencia aceptada, deshacer y reproducción.
- [ ] Escucha, anuncios y rendimiento en teléfono real: requiere publicar la web, APK nueva y dispositivo del propietario.
- [ ] El master sigue en la pantalla web; K-Tune, Wide y Space ya están en el motor C++ y esperan la prueba en teléfono.

# Otros pendientes
- [ ] Anuncio nativo real: prueba física requiere APK nueva y dispositivo.
- [ ] Microvideos por sección: espera elección de formato del propietario.
- [x] Blindaje cliente de KRONES: el saldo se deriva de un registro de movimientos con ids deterministas, la nube manda sobre el teléfono y una copia local solo aporta lo que no alcanzó a sincronizarse. 211 pruebas y navegador con cuenta simulada: saldo antiguo migrado sin pérdida, intento de inflar el saldo local rechazado y movimiento local sin sincronizar acreditado.
- [x] Blindaje de servidor para KRONES: la función `krona-wallet` de Appwrite decide cada ganancia y cada gasto. El teléfono solo manda un motivo; el importe, los límites y la verificación del like viven en el servidor. 15 comprobaciones con Appwrite simulado y navegador con cuenta simulada: el saldo del servidor manda sobre el del teléfono, un teléfono manipulado sigue viendo el de siempre y el teléfono nunca envía un importe.
- [x] Tabla `krona_wallet` creada en Appwrite (cerrada a usuarios, probada con un registro de 2.000 movimientos).
- [x] Función `krona-wallet` creada y desplegada en Appwrite (Node 22, ejecución solo para usuarios con sesión) y su ID puesto en la app. 15 comprobaciones reales contra Appwrite con dos cuentas de prueba ya borradas.
- [x] Ver el saldo con una cuenta real en el sitio publicado: la web ya está publicada con el servidor conectado; una cuenta de prueba entró, llamó al servidor y mostró 450 Krones sin errores. Falta que el propietario revise su propio saldo.
- [ ] Dos peticiones simultáneas de la misma cuenta pueden pisarse (lectura y escritura sin bloqueo).
- [ ] El servidor aún no comprueba que un `juez_like`, un `clan_win` o un `liga_win` existan de verdad, solo paga cada id una vez.

# Estudio: pendientes del día anterior
- [x] Controles de grabación abajo, carátulas propias por efecto, cancelar afinación anterior y ajuste de retraso al grabar.
- [ ] Escuchar el ajuste de retraso en un teléfono real (depende del modelo; requiere dispositivo).

# Mejoras actuales del estudio
- [x] Optimizar cambios de AutoPitch sin parar la escucha durante el cálculo.
- [x] EQ de pista en Efectos y EQ/masterización general en escucha y exportación.
- [x] Descargas WAV/MP3 y biblioteca local con nombres, descarga y carga de mezcla.
- [x] Corregir afinación y comprobar reproducción, guardado y descargas.

- [ ] Comprobar escucha y descargas en teléfono Android real (espera dispositivo; navegador comprobado con cuenta simulada).

# Mejoras aprobadas del estudio
- [x] Pantallas de pistas, Efectos/EQ/Mezcla y exportación según referencias.
- [x] Detector de tonalidad del beat con estimación y ajuste manual.
- [x] Afinación marcada y escucha de los mismos efectos al reproducir y exportar.
- [x] Pruebas de audio y comprobación del flujo en navegador.

# Nuevas reglas
- [x] Likes permanentes y +25 KRONES al autor por cada like recibido.
- [x] Verificado entrega 50.000 KRONES al mes; modo de prueba retirado (suscripción pendiente de pasarela de pago).
- [x] Liga: temporada de 31 días, entrada 1.000, premio 10.000 al ganador de cada sección, sección bloqueada, solo tema nuevo.
- [x] Liga: subida inmediata al pagar con inscripción automática, Top de las 3 secciones (espectador fuera de la tuya), «Lo mejor del mes» y Salón de la Fama por temporada.

# Comunidad y rankings
- [ ] Avisos de nuevas versiones para todos los usuarios (bloqueado: elegir/conectar servicio de campañas y suscripción voluntaria; no usar correos de app para anuncios de producto).
- [x] Recomendaciones en Para Ti basadas en escuchas de géneros y artistas de cada cuenta, conservando promociones y orden sin historial.
- [x] Actualizar el correo oficial a kronamusic01@gmail.com en contactos, privacidad, eliminación y denuncias.
- [x] Ajustes legales/técnicos preparados comprobados; «Descarga KRONA» con icono arriba a la derecha de la web, accesible antes y después del login; páginas públicas de descarga/eliminación incluidas en sitemap y metadatos de Liga completos.
- [x] Registro: dos casillas legales sin marcar, confirmación de edad y fecha/versiones guardadas en la cuenta. Formularios y persistencia cubiertos por pruebas; sin sesión real para comprobar Appwrite.
- [x] Textos internacionales: derechos locales, cancelación/reembolsos, reclamaciones de autor y privacidad sin prometer cumplimiento universal.
- [x] Solicitud de eliminación desde ajustes y página pública preparada; se comunica explícitamente que requiere enviar correo y tramitar manualmente.
- [ ] Eliminación definitiva de cuentas (bloqueado: acceso administrativo y titular legal aún no confirmado por el propietario).
- [x] Descarga web y bloqueo de APK antigua preparados con comprobación de versión y aviso negro; sin bloqueo cuando falta URL o conexión, comprobado con pruebas.
- [x] Descarga activada con la APK aportada por el propietario: KRONA 1.0.0, versión interna 1, firmada, Android 7 o superior; mínimo obligatorio 1 y URL pública directa https://kronamusic.app/krona.apk con redirección al recurso CDN.
- [x] Comprobar en navegador de PC y móviles las páginas públicas, descarga y rechazo de registro sin aceptación; pruebas de formularios, registro y actualización aprobadas.
- [ ] Comprobar registro y eliminación con una cuenta real y actualización en Android (bloqueado: no hay sesión real ni dispositivo Android conectado).
- [x] Lanzamientos: Colaboración Sí/No obligatoria, selección por nombre de artistas registrados y créditos compartidos en perfiles/rankings/analíticas; likes e inyecciones de Juez comparten tema sin transferir propiedad. Pruebas de colaboración y publicación aprobadas.
- [x] Modo lectura sin conexión: barra no bloqueante, datos por cuenta, navegación libre y acciones rechazadas sin cambiar saldo; 182 pruebas y navegador móvil/escritorio con cuenta simulada, sin errores. Revalidación de sesión al reconectar cubierta por pruebas.
- [ ] Comprobar el worker generado y el arranque offline publicado/APK (bloqueado: todavía no existe dist/client/sw.js en el entorno de vista previa ni hay teléfono conectado; requiere publicar y una primera apertura con internet para guardar interfaz y cuenta).
- [x] Reconexión automática: cierra el aviso sin recargar la pantalla montada; la pantalla local de Android comprueba alcance y vuelve a la URL anterior.
- [x] Pantalla local sin conexión para Android y aviso al perder internet dentro de la app; botón Reintentar y recuperación sin cerrar sesión.
- [ ] Comprobar arranque sin internet en una APK nueva (bloqueado: no hay dispositivo Android conectado).
- [x] Juez: publicación/cambio por 2.000 KRONES, retiro del apartado y +10 por like al dueño; premio semanal de clan de 5.000 por integrante; iconos diferenciados de notificación. 155 pruebas y flujo de dos cuentas simuladas: saldo, recarga, cambio, retirada y devolución por error.
- [ ] Comprobar los nuevos premios con cuentas reales y los iconos en una APK nueva (bloqueado: no hay sesión real ni dispositivo Android conectado). Los premios se acreditan al entrar; no hay cobro ni premios verificados por servidor.
- [x] Comentarios en demos comprobados con envío y recarga; bloqueo elimina seguimiento mutuo y oculta Seguir hasta desbloquear, sin ocultar temas ni recuperar seguimientos antiguos. Navegador con dos cuentas simuladas; verificación real y APK pendiente por los bloqueos indicados abajo.
- [x] Compartir con enlaces reales y selector nativo Android; búsqueda de temas/artistas sin distinguir acentos ni espacios duplicados.
- [x] Denuncias por correo, bloqueo persistente por cuenta y bienvenida inicial; navegación móvil sin etiquetas solapadas.
- [x] Ajustes con sección «Cuentas bloqueadas», desbloqueo directo y perfil/chat bloqueado como «Usuario no encontrado». 129 pruebas aprobadas; flujo de bloqueo, desbloqueo y recarga comprobado en navegador con cuenta y nube simuladas, sin errores.
- [x] Icono 512×512, gráfico 1024×500 y cinco capturas 1080×1920 para Google Play, inspeccionados sin inventar usuarios o estadísticas.
- [x] 122 pruebas aprobadas; navegador comprobó búsqueda, correo de denuncia, compartir, bloqueo/desbloqueo tras recarga y bienvenida con cuenta simulada, sin errores.
- [ ] Verificar bloqueos, compartir nativo y capturas con una sesión real en APK (bloqueado: no hay sesión real disponible ni teléfono Android conectado).
- [x] Subidas de audio: WAV, FLAC, MP4/M4A y otros formatos compatibles se convierten automáticamente a MP3 antes de publicar; las demos recortadas también se guardan como MP3. Conversión real de WAV/FLAC/MP4 comprobada en Chromium y formulario cubierto por pruebas.
- [x] Política de privacidad pública en /privacidad, accesible sin cuenta ni solicitud de permisos.
- [x] Contacto de privacidad y eliminación añadido con el correo confirmado del propietario.
- [x] AdMob conectado: unidad intersticial indicada y recompensada previamente guardada; consentimiento, +500 solo al completar, cinco por ventana de 24h y persistencia por cuenta. 92 pruebas aprobadas; flujo con cuenta y puente Android simulados verificado tras recargas, sin impresiones reales. Patrocinadores ficticios retirados.
- [x] Unidad recompensada rectificada con la captura de AdMob del usuario; aplicación e intersticial coinciden con sus capturas. Límite de cinco recompensados por ventana de 24 horas conservado.
- [ ] Comprobar anuncios en APK con AdMob (bloqueado: no hay teléfono Android conectado).
- [x] Estudio interno reemplazado por «Abrir en BandLab»; pruebas de apertura Android con/sin instalación y navegación web con sesión simulada; grabaciones locales conservadas.
- [x] Estudio: cuatro pistas, grabación sincronizada con cuenta atrás, formas de onda, presets, mezcla por pista, exportación estéreo con nota estimada y envío a publicación; permisos al entrar. Comprobado con cuenta real temporal: beat + voz, WAV estéreo La, guardado tras recargar y envío a Demos; 77 pruebas aprobadas.
- [ ] Comprobar apertura de BandLab en APK nueva (bloqueado: no hay dispositivo Android conectado).
- [x] Arena: demos recortadas antes de subir (30 segundos máximo), Para Ti con lanzamientos completos; guardado confirmado antes de cerrar publicación.
- [x] Duelos: postulaciones, invitaciones aceptadas, votos create-only y resultado a las 24 horas desde aceptación; logros conectados a duelos terminados.
- [x] 71 pruebas; navegador con dos cuentas simuladas confirmó invitación, aceptación, voto tras recargar y subida de 30s desde audio de 65s; móvil/escritorio sin desbordamiento.
- [ ] Verificar publicación y duelos contra Appwrite real (bloqueado: no hay sesión real disponible ni acceso para comprobar Row Security y ausencia de permisos generales Update/Delete). La UI funciona con eventos guardados; protección antifraude completa requiere validación de servidor.
- [x] Mensajes de clan y comentarios compartidos comprobados entre dos cuentas y tras recargar; contador real y registro con nombre, @, descripción y foto elegida.
- [x] Likes y reproducciones sincronizados en Appwrite; repetición y recarga verificadas con cuenta real, exclusión del autor cubierta por pruebas.
- [x] Conexión preparada para publicaciones compartidas, directorio de perfiles, follows, likes y mensajes directos.
- [x] Perfiles con seguir, mensajes, canciones, clan y logros reales; seguidores y seguidos en mi perfil.
- [x] Ranking de clanes por suma de likes de sus miembros, sin anuncios en las listas.
- [x] 33 pruebas aprobadas; pantallas comprobadas con respuestas simuladas; inicio de sesión real conservado sin errores.
- [x] Cinco tablas sociales activadas y lectura real de perfiles, likes y temas comprobada.
- [ ] Importar perfiles de cuentas antiguas que todavía no han vuelto a entrar (bloqueado: acceso administrativo de Appwrite).
- [ ] Verificar con dos cuentas reales publicaciones, seguimiento y mensajes (bloqueado: tablas y sesiones reales no disponibles).- [x] Redes sociales con logo en el perfil, abrir perfil tocando nombre/foto en cualquier sección y punto verde/rojo de conexión en mensajes.
- [x] Bloqueo bilateral de chats, comentarios y perfiles sin ocultar temas públicos ni alterar rankings; 134 pruebas aprobadas y navegador con dos cuentas simuladas. Pendiente la comprobación con cuentas reales y APK indicada arriba.
