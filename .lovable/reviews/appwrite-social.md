# Activar comunidad en Appwrite

La app ya tiene preparada la conexión; estas tablas todavía deben existir en tu Appwrite para que usuarios distintos vean las publicaciones, seguidores y mensajes. No pongas claves privadas en la app.

## 1. Crear cinco tablas

En tu proyecto de Appwrite, abre la base de datos `6b04ce38002593a5f56a`. Crea estas tablas usando exactamente estos **ID** (el nombre puede ser el mismo):

| ID de tabla | Qué guarda |
| --- | --- |
| `krona_profiles` | Perfiles públicos y usuarios seguidos |
| `krona_collabs` | Publicaciones de colaboradores |
| `krona_clans` | Nombre e insignia de cada clan |
| `krona_likes` | Likes de cada usuario a canciones |
| `krona_messages` | Mensajes privados entre dos usuarios |

En **cada tabla**, añade una columna de texto **String** llamada `payload`, tamaño **65535**, obligatoria (**Required**), sin valor predeterminado. Espera a que esté disponible.

## 2. Permisos

- Activa **Row Security / Seguridad de filas** en las cinco tablas.
- En permisos de tabla, permite **Create / Crear** al grupo **Users / Usuarios**.
- En las primeras cuatro tablas, permite **Read / Leer** a **Users / Usuarios**.
- En `krona_messages`, **NO** concedas Read a Users ni a Any: la app asigna lectura de cada mensaje solo a las dos personas de la conversación.
- **No** concedas Update ni Delete a Users o Any en ninguna tabla: la app limita cada fila a su propietario.

Después, vuelve a abrir la app con una cuenta. Las listas se actualizan cada 15 segundos y las publicaciones propias aparecen al enviarse.

## Cuentas anteriores y canciones

- Las cuentas nuevas y anteriores crean su perfil público al entrar a la app después de activar estas tablas. No se publica el correo ni las preferencias privadas.
- Para mostrar **todas las cuentas antiguas sin esperar a que entren**, hace falta una importación administrativa dentro de Appwrite; el navegador no puede enumerar cuentas privadas. Este paso no está hecho.
- Cada canción se relaciona con su autor mediante los permisos de su fila. Las canciones antiguas sin permiso individual de propietario necesitan corregirse en Appwrite; no se adivina el autor por su nombre.
- Los puntos del clan son la suma de likes de las canciones de sus miembros actuales. No se usan puntos de demostración.

## Comprobación con dos cuentas

1. Entrar con ambas cuentas y comprobar que aparecen en la lupa.
2. Publicar una colaboración desde una cuenta y verla desde la otra.
3. Seguir a la primera desde la segunda y comprobar Seguidos / Seguidores.
4. Enviar un mensaje y comprobar que la otra cuenta lo recibe.
5. Dar like a una canción de un miembro y comprobar que el clan suma un punto.

No se ha comprobado esta conexión con cuentas reales desde Lovable: no tengo acceso a tu sesión ni a la consola de Appwrite.

**Límite importante:** el control concurrente de ocho miembros por clan sigue siendo el control de la app; para impedir de forma autoritativa que dos usuarios ocupen la última plaza simultáneamente se necesita una función de Appwrite. Las tablas de mensajes añadidas cubren conversaciones directas, no sustituyen el chat de clan local existente.