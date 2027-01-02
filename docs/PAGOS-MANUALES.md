# Pagos manuales de CAJA: diseño técnico

**Estado: propuesta.** No se aplicó ninguna migración ni se desplegó nada. `LIC.modo` sigue en `"off"`: la app publicada funciona igual que hoy y no llama a este servicio.

No hay precios, números, bancos ni datos de contacto puestos de ejemplo: todo eso lo carga el propietario desde su panel.

## Recorrido del cliente
1. Abre **Mi cuenta y plan** y elige mensual o anual. Nace una solicitud **pendiente** con un código, por ejemplo `CAJA-3F9A1C07`.
2. Ve el total y los medios de pago del propietario, y paga por fuera de CAJA.
3. Registra con qué pagó, el número de operación y la fecha. Pasa a **en verificación**. Puede corregir los datos mientras espera.
4. Cuando el propietario aprueba, ve el plan activo y hasta cuándo. Si lo rechaza, ve el motivo y puede intentarlo otra vez.
5. Nada se cobra solo. Para seguir, renueva; si lo hace antes de vencer, el tiempo se suma al final. Puede marcar «No renovar más» y conserva lo pagado.

No se suben capturas ni comprobantes, y registrar un pago no da acceso.

## Recorrido del propietario
**Mi cuenta y plan → Pagos y planes** (o `?a=propietario`):

- **Por revisar:** compara la solicitud con su Yape, Plin o banco, escribe el importe que realmente entró y aprueba o rechaza.
- **Clientes:** estado y vencimiento. **Historial:** pagos resueltos, anulación y auditoría.
- **Precios y medios:** plan mensual y anual, medios de pago y días de gracia.

## Estados
| Solicitud | Significa | Puede pasar a |
|---|---|---|
| `pendiente` | eligió plan, falta registrar el pago | `en_revision`, `rechazado`, `desistido` |
| `en_revision` | registró operación y fecha | `aprobado`, `rechazado`, `desistido` |
| `aprobado` | el propietario confirmó el ingreso | `anulado` |
| `rechazado`, `desistido`, `anulado` | cerrada | (se crea otra) |

El estado de la licencia se calcula de los periodos aprobados: `active`, `canceled` (no renovará, aún con tiempo), `past_due` (en gracia) o `expired`. Vencido, se puede ver y descargar todo; no registrar.

## Tablas nuevas (esquema `saas`, cerrado a la API)
| Tabla | Guarda |
|---|---|
| `owners` | Un propietario por producto: emisor e id verificados de Auth |
| `payment_methods` | Medios de pago. Cambiar uno crea otra fila; la anterior queda |
| `payment_requests` | Solicitudes: copia del precio aceptado, operación, fecha, estado, motivo y correo |
| `license_periods` | Un periodo por pago aprobado, con inicio y fin |

`plans` y `audit_log` ya existían. Se agrega un solo plan activo por periodo, y la auditoría rechaza cambios y borrados.

## Seguridad
- **Quién aprueba:** la función comprueba la sesión y la base vuelve a comprobar que sea el propietario. Ver el botón o abrir `propietario.js` no da permiso. El propietario solo se nombra desde el editor SQL.
- **Aprobar exige** que el pago esté registrado, que el importe recibido sea exacto, que los datos no hayan cambiado mientras se miraban y que la operación no se haya usado en otro pago aprobado del mismo medio y fecha. Si el número se repite, el panel avisa.
- **Concurrencia:** cada solicitud tiene una versión que sube con cualquier cambio. El panel envía la versión, la operación, la fecha y el medio que mostraba; la base los compara con la fila bloqueada. Si el cliente cambió algo, aunque sea solo la fecha o el medio, responde 409, no guarda nada y pide actualizar. Vale para aprobar, rechazar y anular. Dos aprobaciones a la vez se atienden en fila: la segunda encuentra la solicitud resuelta, y la base no admite dos periodos de la misma solicitud.
- **Licencia:** el servidor la firma (ES256) en cada consulta, con vencimiento. La llave privada nunca sale del backend.
- **Separación:** cada consulta del cliente se filtra por su cuenta (emisor e id, nunca por correo). No cambia `caja_datos` ni sus reglas.
- **Tarjetas:** los campos rechazan números que parecen de tarjeta. No se piden claves ni códigos. La cuenta bancaria del propietario es solo para recibir, y la ve quien tiene una solicitud abierta.

### Límites
- El número de operación lo escribe el cliente: **no prueba el pago**. La prueba es ver el dinero en la cuenta.
- Quien entre a la cuenta del propietario puede aprobar pagos. Conviene una contraseña larga y única.
- Al anular, un equipo sin internet puede seguir hasta que venza su último comprobante (`LICENCIA_HORAS`, 72 si falta).
- No hay avisos por correo ni al celular: el propietario debe abrir el panel, y el cliente, su cuenta.

## Otra pasarela (Culqi u otra)
`saas-core/functions/_shared/pasarelas.js` tiene el contrato y el registro. Se escribe un adaptador, se registra y se pone su nombre en `SAAS_PASARELA`. Una prueba usa una pasarela inventada para comprobar que entra sin tocar el servicio. **El adaptador de Culqi no está hecho**: hay que escribirlo y probarlo con su documentación y una cuenta de prueba. Su forma de pago en pantalla puede exigir cambios en la app, que hoy solo sabe llevar a una dirección de pago.

## Encendido (cada paso necesita aprobación)
1. En un Supabase **de prueba**: `001_base.sql`, luego `003_pagos_manuales.sql`.
2. Desplegar solo la función `saas` (`verify_jwt = true`), sin `SAAS_PASARELA`. Secretos: `LICENCIA_LLAVE_PRIVADA`, `SAAS_EMISORES`, `SAAS_ORIGENES`.
3. Desde el editor SQL, con el id de Auth del propietario:
   ```sql
   select saas.dar_acceso_propietario('https://<proyecto>.supabase.co/auth/v1', '<uuid>', array['caja'], '<quién lo hace>');
   select saas.nombrar_propietario('https://<proyecto>.supabase.co/auth/v1', '<uuid>', array['caja'], '<quién lo hace>');
   ```
   La primera da el acceso permanente; la segunda, el panel.
4. Poner `LIC.url` y `LIC.claves` **dejando `modo: "off"`**. Abrir `?a=propietario` y cargar precios y medios.
5. Probar todo el recorrido. Repetir en producción.
6. Solo al decidir cobrar: `LIC.modo = "on"` y, al final, `002_caja_exige_plan.sql`.

**Antes del paso 6 hay que decidir qué pasa con quienes ya usan CAJA gratis:** sin plan quedarían en solo lectura.

Revertir: `modo: "off"`, `002…down.sql`, `003…down.sql`. Las reversiones no tocan los datos de CAJA; la de 003 borra solicitudes y periodos, así que antes hay que exportarlos.
