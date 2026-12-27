# Servidor de KRONES en Appwrite

Este es el único lugar donde se decide cuánto vale cada ganancia y cada gasto.
El teléfono ya no guarda el saldo: pide un motivo y el servidor responde con el
saldo real.

## 1. Crear la tabla del monedero

En la consola de Appwrite:

1. Abre **Database** → la base `6b04ce38002593a5f56a`.
2. **Create table** → nombre `krona_wallet`.
3. Columna: `payload` — tipo **String**, tamaño **8000**, requerida.
4. **Enable Row Security** en la tabla.
5. Permisos de la tabla: **ninguno** para `users` ni `any`. Solo la clave del
   servidor (la función) debe poder leerla y escribirla.

Copia el **Table ID** que te da Appwrite. Lo necesitas en el paso 3.

## 2. Crear la función

1. **Functions** → **Create function**.
2. Runtime: **Node.js 22**. Tipo: **Web function**.
3. Nombre: `krona-wallet`.
4. En **Settings → Execution**, añade el rol **Users** a *Execution*
   (así la app puede llamarla; sigue sin poder leer la tabla por su cuenta).
5. Abre el editor de código y reemplaza `src/main.js` por el contenido de
   `functions/krona-wallet/src/main.js`.

## 3. Variables de la función

En **Settings → Environment variables** agrega:

| Nombre | Valor |
| --- | --- |
| `KRONA_DATABASE_ID` | `6b04ce38002593a5f56a` |
| `KRONA_WALLET_TABLE_ID` | el Table ID del paso 1 |
| `KRONA_LIKES_TABLE_ID` | `6b0785350006e2a2e0e6` |
| `KRONA_TRACKS_TABLE_ID` | `6b04ce74001cc02b3b6c` |

`APPWRITE_FUNCTION_API_ENDPOINT`, `APPWRITE_FUNCTION_PROJECT_ID` y
`APPWRITE_FUNCTION_API_KEY` ya las pone Appwrite solo.

## 4. Desplegar

**Create deployment** → espera a que quede **Ready**.

## 5. Decirle a la app el ID de la función

Copia el **Function ID** y pégalo en `src/lib/appwrite.ts`, en
`APPWRITE_CONFIG.walletFunctionId`. Sin eso, la app sigue funcionando con el
monedero local de siempre.

## Qué decide el servidor

| Motivo | KRONES | Límite que pone el servidor |
| --- | --- | --- |
| `ad` | +100 | 5 por cada 24 horas |
| `external_listen` | +25 | 6 por cada 24 horas |
| `duel_vote` | +5 | una vez por voto |
| `like` | +25 | solo si el oyente realmente le dio like al tema y el tema es tuyo |
| `juez_like` | +10 | una vez por like |
| `verified` | +50.000 | una vez por mes |
| `clan_win` | +5.000 | una vez por semana |
| `liga_win` | +10.000 | una vez por temporada y sección |
| `boost` | −100 | exige saldo suficiente |
| `liga_entry` | −1.000 | exige saldo suficiente |
| `juez_entry` | −2.000 | exige saldo suficiente |
| `juez_refund` | +2.000 | una vez por devolución |

## Qué sigue sin hacer

- El servidor no comprueba todavía que un `juez_like`, un `clan_win` o un
  `liga_win` existan de verdad: los paga una sola vez por id, pero un usuario
  técnico podría pedir ids que nunca ocurrieron.
- No hay pasarela de pago: las compras de paquetes no se acreditan aquí.
