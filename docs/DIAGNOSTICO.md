# CAJA: diagnóstico y plan

Revisión del 1 de enero de 2027 sobre `main` (73439a9, v101).

## Cómo está hecha
| Pieza | Dónde | Notas |
|---|---|---|
| App | `index.html` (~8 900 líneas) | HTML, CSS y JS juntos. No se reestructura en esta fase. |
| PWA | `sw.js`, `manifest.webmanifest` | Red primero, copia si no hay señal. Hay que subir `caja-vNN` en cada cambio. |
| Cuenta | Supabase Auth (proyecto compartido con FOCO y GYM) | Correo y contraseña; sesión en `localStorage`. |
| Datos | tabla `caja_datos`, una fila por usuario | RLS por `auth.uid()` en leer, crear y cambiar; no hay política de borrado. El trigger `app_datos_guard` controla la versión. |
| Sincronización antigua | JSONBin | La llave la pone el usuario y vive en su equipo. |
| Fotos | IndexedDB `caja-fotos`, con copia en la nube | |
| Vouchers | `lib/ocr` (Tesseract) y `lib/pdf` | La lectura ocurre en el equipo. |
| Publicación | `.github/workflows/publicar.yml` | **Todo lo que entra a `main` se publica** en GitHub Pages. |
| Pruebas / CI | No había | Se agregan en `pruebas/`. |

## Hallazgos
| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| 1 | **Alta** | Al cerrar sesión los datos quedan en el equipo; si entraba otra cuenta, **subían a la cuenta de esa otra persona**. Reproducido. | Corregido y probado |
| 2 | Media | «Olvidé mi contraseña» abría CrediCero, en el sitio de PAPOTAS. CAJA dependía de otro producto. | Corregido: termina en CAJA |
| 3 | Media | No existe forma de borrar la cuenta y los datos de la nube desde CAJA. | Pendiente: requiere backend y política |
| 4 | Media | La cuenta es la misma de FOCO, CrediCero y GYM: cambiar la contraseña la cambia en todos. | Se avisa; no se migra |
| 5 | Baja | Supabase tiene apagada la protección contra contraseñas filtradas; el mínimo es de 6 caracteres. | Lo activa el dueño en el panel |
| 6 | Baja | Hay un solo sitio web y una sola base: no existe un entorno de prueba separado. | Pendiente antes de cobrar |
| 7 | Baja | Los errores de CAJA solo quedan en el equipo. | Pendiente |

## Plan
1. **Experiencia comercial (este cambio).** `conoce.html`, primera cuenta guiada, datos de ejemplo borrables, resultado del mes, Mi cuenta y plan, adaptador de licencia apagado, pruebas.
2. **Backend de licencias (PR aparte).** Propuesta en `saas-core/`: tablas, funciones, Mercado Pago en sandbox. No se despliega sin aprobación.
3. **Encendido.** Solo con precio, términos, contacto de soporte y una compra completa probada en sandbox.

Criterio de salida: una cuenta de prueba activa, usa, cancela y recupera la licencia, y la del propietario sigue funcionando.

## Métricas propuestas (sin instalar)
Visita a la página, toque en «Probar», cuenta creada, primer movimiento, inicio de pago, suscripción activa, renovación, cancelación, pago fallido y uso a 7/30/90 días. Solo el nombre del evento y la fecha; nunca montos, textos, cuentas ni correos.

## Decisiones que son del dueño
Precio y moneda; prueba gratis y días; días de gracia; correo de soporte; términos, privacidad y retención; qué pasa con quienes ya usan CAJA sin pagar.
