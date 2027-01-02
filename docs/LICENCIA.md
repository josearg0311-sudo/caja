# Licencia de CAJA: contrato entre la app y el servicio

La app (`licencia.js`) no decide nada: muestra lo que firma el servidor.

## Encendido
En `index.html`, constante `LIC`:

| Campo | Valor |
|---|---|
| `modo` | `"off"`: CAJA no cobra y todo funciona (hoy). `"on"`: manda el servicio. Cualquier otro valor en la web publicada se trata como `"on"`. |
| `url` | Base del servicio, sin `/` al final |
| `claves` | Llaves **públicas** `[{kid, x, y}]` (P-256). La privada solo vive en el backend. |

En `localhost`, las pruebas pueden cambiar `LIC` con `sessionStorage["caja-lic-dev"]`. En la web publicada no se lee.

## Servicio
Todas llevan `Authorization: Bearer <token de Supabase>`.

| Ruta | Respuesta |
|---|---|
| `GET /licencia?producto=caja` | `{ comprobante }` |
| `GET /planes?producto=caja` | `{ cobro: "manual" \| "pasarela", planes: [{ id, periodo, moneda, importe, prueba_dias }] }` |
| `POST /checkout` `{ producto, plan }` | `{ url }` de la pasarela. Solo existe si hay una configurada; la app rechaza dominios que no conoce |
| `POST /cancelar` `{ producto }` | `{ ok: true }`; cancela la renovación, no borra datos |
| `GET /pagos`, `POST /solicitar`, `/reportar`, `/desistir`, `GET /admin`, `POST /admin-*` | Pagos manuales: ver `PAGOS-MANUALES.md` |

Errores: código HTTP y `{ mensaje }` apto para mostrar.

## Comprobante
JWS compacto ES256. `iss: "saas-core"`, `aud: "caja"`, `sub`: id del usuario, `estado`, `acceso: "total" | "lectura"`, `dueno?`, `periodo?`, `prueba_fin?`, `periodo_fin?`, `gracia_fin?`, `cancela_al_cierre?`, `manual?` (pagado a mano: vence, no se renueva solo), `iat`, `exp` (segundos).

- Si la firma, el producto, el usuario o la fecha no cuadran, no hay acceso de escritura.
- **Sin internet** vale el último comprobante firmado hasta su `exp`. La propuesta es 72 horas; lo decide el servidor. Para exigir conexión siempre, emitir `exp` de pocos minutos.
- La URL de retorno del pago no activa nada: solo muestra «confirmando».

## Sin plan activo
Se puede entrar, ver, buscar y descargar. No se puede agregar, cambiar ni borrar. Nada se borra solo.

## Límite honesto
El código corre en el navegador: alguien con conocimientos puede modificar **su propia copia** y escribir en su equipo. Lo que no puede es guardar en la nube, si además se aplica la regla de servidor (respuesta **402** en `caja_datos`, en `saas-core`). La app ya maneja ese 402: deja los cambios en cola y los sube al activarse el plan.
