# Kronamusic

Crea una aplicación móvil oscura y eléctrica para artistas emergentes urbanos llamada "KRONA". Debe diseñarse y comportarse 100 % como una app nativa de celular (pantalla completa en móvil, vista tipo teléfono centrada en escritorio, sin menús ni pies de página de web tradicional, con barra de navegación inferior fija y transiciones fluidas entre vistas).



Estética visual: fondo negro profundo (#0A0A0A), tarjetas gris carbón (#141414), bordes sutiles y acentos en verde lima neón (#B8FF00). Incluye datos de prueba realistas en español (artistas, temas urbanos, portadas, clanes y chats) para que toda la app sea interactiva.



Estructura y funcionalidades exactas:



1. Cabecera superior y Navegación inferior:

- Cabecera fija arriba con el logo "KRONA", contador visible de moneda interna (ej. "450 Krones") y botón "+" para abrir Estudio Express.

- Barra inferior fija con 5 pestañas: "Arena", "Rankings", "Comunidad", "Mensajes" y "Perfil".

- Reproductor de audio persistente justo encima de la barra inferior cuando suena un tema (play/pausa, progreso, título, artista y cambio entre snippet 30s y tema completo).



2. Arena (Inicio):

- Dos pestañas arriba: "Para Ti" y "Duelos 1v1".

- En "Para Ti": tarjetas de temas en estilo feed móvil con portada, artista, título, etiqueta de género musical, onda de audio visual del snippet de 30s y botón "Reproducir tema completo".

- Columna de acciones a la derecha (Like/Voto, Comentarios con etiquetas rápidas de feedback como "Mix limpio" o "Flow duro", y Compartir) con buen margen derecho y el texto centrado debajo de cada ícono para que nunca quede pegado al borde de la pantalla.

- En "Duelos 1v1": enfrentamiento entre dos snippets del mismo género para votar por el mejor, ganando +5 Krones por cada voto.



3. Rankings (Top Artistas y Top Temas):

- Selector principal entre "Top Artistas" y "Top Temas".

- Filtros horizontales por género musical: "Todos", "Trap", "Reggaetón", "R&B", "Rap", "Drill".

- Lista con posición, avatar o portada, género, votos/reproducciones y flecha de tendencia (+2, -1, etc.).



4. Estudio Express (Subir canción + Género + Promoción con Krones):

- Modal o pantalla limpia para subir un tema: selector de archivo de audio, título, portada, recorte visual del snippet de 30s y selector obligatorio de "Género musical" (Trap, Reggaetón, R&B, Rap, Drill) para que el tema aparezca en su género y ranking.

- Selector de modo: "Lanzamiento", "Demo (Feedback)" o "Reto / Batalla".

- Campos para enlace externo (BandLab, Spotify, YouTube, Instagram) y créditos (Beatmaker y Mezcla).

- Interruptor/opción para "Impulsar tema" gastando monedas internas (ej. 100 Krones) para darle mayor visibilidad.



5. Comunidad (Clanes Competitivos y Colaboraciones):

- Dos pestañas: "Clanes" y "Colaboraciones".

- En "Clanes": lista de pequeños clanes competitivos (máx. 8 miembros) con insignia, puntos grupales, miembros y opción para crear o unirse a un clan.

- En "Colaboraciones": publicaciones de artistas y productores buscando feats, beats o mezcla.



6. Mensajes:

- Lista de chats directos con otros artistas y chat grupal del clan, con indicador de mensajes no leídos y vista de conversación donde se puedan enviar mensajes nuevos.



7. Perfil de Artista:

- Banner, avatar, nombre artístico, clan actual, saldo de Krones y un ícono de tuerca/ajustes (⚙️) en la esquina superior derecha para editar datos del perfil, enlaces y preferencias.

- Botones "Colaborar" y "BandLab" (enlace externo), insignias de logros y lista de temas subidos con botón de play y opción de "Promocionar con Krones".

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://kronamusic.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/f85776e7-2fc1-40e3-b97e-014c4cb74bd2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
