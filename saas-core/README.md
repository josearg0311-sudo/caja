# saas-core: licencias y suscripciones (propuesta)

**No está desplegado.** Nada de esto se aplicó en Supabase. **CAJA venderá con pagos manuales** (Yape, Plin, transferencia): diseño, tablas y encendido en [`docs/PAGOS-MANUALES.md`](../docs/PAGOS-MANUALES.md). Mercado Pago queda como adaptador apagado, sin probar con la pasarela real; lo que sigue sobre él solo aplica si algún día se enciende. Cuando existan más productos conviene moverlo a su propio repositorio; aquí sirve para revisar y probar el piloto CAJA.

## Qué hay
- `sql/001_base.sql`: esquema `saas` (productos, planes, cuentas, identidades, suscripciones, pagos, accesos, avisos, auditoría). Cerrado a la API.
- `sql/002_caja_exige_plan.sql`: la nube de CAJA rechaza guardar sin plan (402). Se aplica al final.
- `sql/003_pagos_manuales.sql`: propietario, medios de pago, solicitudes y periodos. Se aplica después de 001 y antes de 002.
- `functions/_shared/manual.js`: pagos manuales. `functions/_shared/pasarelas.js`: contrato y registro de pasarelas.
- `functions/saas`: `GET /licencia`, `GET /planes`, `POST /checkout`, `POST /cancelar`. Con `verify_jwt = true`, y además el código valida el token contra Auth.
- `functions/saas-webhook` (no se despliega con pagos manuales): solo `POST /webhook`. Es la única con `verify_jwt = false` y exige la firma de Mercado Pago. El ajuste va por función en `config.toml`, nunca global.
- `pruebas`: Postgres real, con Mercado Pago y Auth simulados.

## Dónde instalarlo
En el proyecto Supabase que comparten CAJA, FOCO y GYM, en su propio esquema. Así `caja_datos` puede comprobar el plan en la misma base. R&R, que usa otro proyecto, se suma agregando su emisor a `SAAS_EMISORES` con `"productos":["rr"]`; sus usuarios no se enlazan por correo. Cada emisor solo sirve para sus productos: una sesión de R&R no abre ni compra CAJA, y al revés.

**R&R y `verify_jwt`:** Supabase rechaza en `saas` los tokens de otro proyecto. Para R&R hará falta una función de entrada propia que valide su token; no se debe apagar `verify_jwt` en `saas`. La app de R&R todavía no consulta este servicio. Falta también conectarla y definir cómo se suman los miembros del estudio a la cuenta que paga (la base ya admite varias identidades por cuenta).

## Cómo decide
El estado se calcula a partir de los pagos confirmados, no se va sumando. Por eso un aviso repetido o fuera de orden no regala ni quita tiempo. El aviso solo indica qué recurso consultar: vale lo que responde Mercado Pago, y el importe y la moneda deben ser los que aceptó el cliente.

| Estado | Cuándo | Acceso |
|---|---|---|
| `incomplete` | sin pago confirmado | lectura |
| `trialing` | prueba autorizada y vigente, una por cuenta y producto | total |
| `active` | pago vigente | total |
| `past_due` | venció y está en gracia (`products.gracia_dias`) | total |
| `canceled` | canceló y aún tiene tiempo pagado | total |
| `expired` | se acabó el tiempo o la gracia | lectura |
| `suspended` | devolución o contracargo, o cuenta bloqueada | lectura |

La gracia debe ser de al menos unos días: el cobro de la renovación no llega en el mismo instante en que vence el periodo.

## Variables de la función (solo en secretos del backend)
`SAAS_PASARELA`: vacía para pagos manuales; `mercadopago` para el adaptador, y solo entonces se piden `MP_*` y `SAAS_RETORNO`.
`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `LICENCIA_LLAVE_PRIVADA` (JWK P-256 con `kid`), `LICENCIA_HORAS` (72 si falta), `SAAS_EMISORES` (`[{"iss","apikey","productos":["caja","foco","gym","comando"]},{"iss","apikey","productos":["rr"]}]`), `SAAS_ORIGENES` (`["https://…"]`), `SAAS_RETORNO` (`{"caja":"https://…/caja/?a=plan&pago=ok"}`). `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` las pone Supabase.

## Orden de encendido con Mercado Pago (no es el plan actual)
1. Proyecto Supabase de prueba. En Mercado Pago, dos cuentas de prueba del mismo país (vendedora y compradora) y el Access Token de la aplicación de la **vendedora de prueba**.
2. `001_base.sql`; desplegar `saas` (`verify_jwt = true`) y `saas-webhook` (`verify_jwt = false`) con `config.toml`; cargar secretos.
3. Crear planes de prueba con `activo = true` y definir la gracia.
4. Acceso del propietario, desde el editor SQL, con el id verificado de Auth (no el correo):
   `select saas.dar_acceso_propietario('https://<proyecto>.supabase.co/auth/v1', '<uuid>', array['caja','foco','comando','gym'], '<quién lo hace>');`
   y otra vez para R&R, con el emisor y el id de su propio proyecto y `array['rr']`. Cada emisor tiene ids distintos: son dos concesiones.
5. En CAJA: `LIC.url`, `LIC.claves` (llave pública) y `LIC.modo = "on"`.
6. Comprar, usar, cancelar, dejar vencer y volver a pagar.
7. Repetir en producción y, al final, `002_caja_exige_plan.sql`.

## Por comprobar en sandbox
- **Firma de los avisos de suscripción.** Una página oficial de Mercado Pago dice que configurar webhooks desde el panel no está disponible para Suscripciones. Si esos avisos llegan sin `x-signature`, el servicio los rechaza con 401 y hay que resolverlo antes de vender.
- Campos exactos de `authorized_payments` y de `free_trial` al crear sin plan asociado.
- Que el plan anual (`frequency: 12`, `months`) se acepte en Perú.
- Que `index.ts` arranque en Supabase. En local ya corre con Deno, PostgREST y Postgres reales (`http.test.mjs`).

## Falta
Conciliación diaria con la pasarela, alertas, avisos por correo antes de renovar o terminar la prueba, historial de pagos en la app, borrado de cuenta, límite general de peticiones y roles de estudio para R&R.

## Revertir
Poner `LIC.modo = "off"`, aplicar `002_caja_exige_plan.down.sql` y, solo si no hubo ventas o ya se exportó el esquema, `001_base.down.sql`. No toca los datos de CAJA.

## Pruebas
`PGURL=postgres://…/base_vacia node --test saas-core/pruebas/saas.test.mjs` (crea roles y esquemas: usar una base desechable).
`PGURL=… node --test saas-core/pruebas/manual.test.mjs` corre después, en la misma base: pagos manuales sin ninguna pasarela.
`PGURL=… POSTGREST=… DENO=… node --test saas-core/pruebas/http.test.mjs` corre después, en la misma base, con la función que se desplegaría. Mercado Pago y Auth son simulados en las dos.
