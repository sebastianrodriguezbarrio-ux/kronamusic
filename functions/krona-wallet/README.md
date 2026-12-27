# Servidor de KRONES en Appwrite

Este es el único lugar donde se decide cuánto vale cada ganancia y cada gasto.
El teléfono ya no guarda el saldo: pide un motivo y el servidor responde con el
saldo real.

## 1. Tabla del monedero (ya creada)

La tabla `krona_wallet` ya existe en la base `6b04ce38002593a5f56a` con el ID
`6b318e6f6b9013b59716`: columna `payload` (String, 1.000.000, requerida), Row
Security activada y sin permisos para `users` ni `any`. Solo la clave del
servidor (la función) puede leerla y escribirla. No hay que tocarla.

## 2. Función (ya desplegada)

La función `krona-wallet` (ID `krona-wallet`) está desplegada con Node.js 22,
entrada `src/main.js`, comando `npm install`, ejecución para el rol `users` y
los permisos `rows.read` y `rows.write`. La app ya la usa a través de
`APPWRITE_CONFIG.walletFunctionId`.

Para volver a subirla tras un cambio: empaqueta `package.json` y `src/` en un
`.tar.gz` y crea un despliegue nuevo activado. Appwrite identifica a la cuenta
con la cabecera `x-appwrite-user-jwt` y le pasa a la función su clave en
`x-appwrite-key`; no hay que configurar variables.

Las cuentas creadas después del 27 de diciembre de 2026 empiezan siempre con el
saldo inicial: solo las anteriores pudieron adoptar, una vez, el saldo que ya
tenían.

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
