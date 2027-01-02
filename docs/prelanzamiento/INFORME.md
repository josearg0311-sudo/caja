# Prelanzamiento comercial de CAJA: informe

Objetivo de la fase: conseguir interesados, validar el producto y preparar el lanzamiento, **sin recibir pagos**. Nada está publicado. La página solo saldrá a internet si fusionas este PR en `main`.

## Qué incluye

| Entrega | Dónde |
|---|---|
| Página comercial y demostración | [`presentacion/`](../../presentacion/index.html) |
| 5 publicaciones para Facebook, 5 para Instagram y 5 para TikTok, 3 guiones, 5 anuncios, descripción y mensajes | [CONTENIDO.md](CONTENIDO.md) |
| Calendario de 30 días y cierre de la beta | [CALENDARIO.md](CALENDARIO.md) |
| Beta gratuita de dos semanas para 10 personas, protocolo y encuestas | [BETA.md](BETA.md) |
| Aviso de privacidad y consentimiento (borrador) | [PRIVACIDAD.md](PRIVACIDAD.md) |
| Identidad, beneficios y guion de demostración en vivo | [MARCA.md](MARCA.md) |
| 13 imágenes y 3 videos | [`piezas/`](piezas), [`videos/`](videos) |

## La página

Los botones principales son «Conocer CAJA» y «Probar demostración». Presenta el problema, la demostración, las funciones, el uso en celular y computadora, la beta y diez preguntas frecuentes.

![Facebook 4](piezas/facebook-4-equipos.jpg)

**La demostración** permite registrar gastos e ingresos, leer un voucher de ejemplo, escribir como en un chat, buscar y ver el análisis. Es un programa aparte que imita a CAJA con datos ficticios: no comparte código ni datos con ella. Empieza con las mismas cifras que muestra la aplicación real con esos datos (S/ 8,140.00 en total y S/ 41.16 para gastar hoy).

**No guarda ni envía nada.** La página tiene bloqueada toda conexión de salida y el envío de formularios. Una prueba coloca datos en el almacenamiento de CAJA, usa la demostración completa y comprueba que no cambiaron.

## Correcciones de la revisión

Cada una tiene una prueba que fallaba con la versión anterior.

| | Antes | Ahora |
|---|---|---|
| 1 | La página invitaba a entrar con el correo y enlazaba a la aplicación | Sin invitación ni enlace mientras falte el aviso de privacidad |
| 2 | `1,500` se guardaba como S/ 1.50 | Son S/ 1,500.00. Un monto dudoso, como `1.500`, no se guarda y se pide aclararlo |
| 3 | En el celular, «Probar demostración» mostraba la lista de pasos | La demostración completa queda a la vista, lista para usar |
| 4 | «Con aviso el día que tocan» | Dice qué requiere un aviso: sincronización, permiso, navegador compatible e instalación en iPhone |
| 5 | «2 menús de 15» anotaba S/ 2 | Si hay duda, pregunta y no anota. Si no se dijo la cuenta, avisa que usó Yape |
| 6 | Cifras y botón partidos en pantallas angostas | Cada cifra en una línea, desde 320 px |
| 7 | No se podía escribir el monto y Tab salía de la ventana | Se escribe, Enter guarda, Tab se queda y el foco vuelve a su lugar |
| 8 | El paso seguía marcado tras deshacer | La marca depende de lo que está registrado |
| 9 | Se elegía participantes antes de cerrar las inscripciones | Cierre el 20, elección el 21. El inicio exige la lista de la beta |
| 10 | Comparaba anuncios por visitas | Los compara por clics |

La interpretación de mensajes de la demostración es una versión simplificada, distinta de la que usa la aplicación.

## Decisiones del propietario

Aprobadas y aplicadas en la página, el contenido y la beta. Detalle en [TEXTOS-PENDIENTES.md](TEXTOS-PENDIENTES.md).

- La beta dura dos semanas (14 días).
- Hoy no hay planes a la venta ni precios definidos.
- Para probar la beta no se pide DNI.
- Se puede dejar la beta y descargar un respaldo. No se ofrece borrar la cuenta, porque esa función no existe.

## Comprobado

| Prueba | Resultado |
|---|---|
| Cálculos de la demostración, deshacer, chat, voucher y búsqueda | Pasa |
| No toca datos de CAJA, no guarda y no envía | Pasa |
| Inscripciones cerradas si falta el formulario o el aviso de privacidad | Pasa |
| 360, 390, 768, 1280 y 1600 px: sin desborde, con imágenes completas | Pasa |
| La aplicación real descarga el respaldo, el Excel y el PDF (con datos ficticios) | Pasa, a mano |
| Videos de TikTok: las cifras y textos del guion salen en la demostración actual | Pasa |
| Accesibilidad automática (WCAG 2.1 A y AA) y uso con teclado | Pasa |

Son 12 pruebas en `pruebas/presentacion.test.js`, 31 en `pruebas/presentacion-correcciones.test.js` y 4 en `pruebas/presentacion-videos.test.js`, en Chromium. **No se probó en un iPhone ni en un Android reales.** La revisión automática de accesibilidad no reemplaza a una persona.

## Lo que no cambia

`index.html`, `sw.js`, Supabase, autenticación, licencias y lógica financiera quedan iguales. No hay cobros, preventa, suscripción ni checkout. Los pagos manuales siguen preparados en su propio PR, sin activar.

Hay un cambio fuera de la página: el programa que publica el sitio ahora deja fuera `docs/` y `pruebas/`, para que estos documentos no salgan en la web. Es la misma línea que ya trae el PR 1.

## Antes de publicar

1. **Habrá dos páginas de presentación, por decisión del propietario.** `conoce.html` (PR 1) se abre desde la aplicación. `presentacion/` es la de esta campaña: usa siempre esta en redes y anuncios. Si cambia una función o una condición, hay que actualizar las dos.
2. **Este repositorio es público.** El contenido y el plan de la beta se pueden leer en GitHub desde que se subió la rama.
3. **Inscripciones.** Siguen cerradas hasta que completes y apruebes [PRIVACIDAD.md](PRIVACIDAD.md), con un procedimiento para atender pedidos sobre datos personales.
4. **La aplicación también necesita su aviso de privacidad** antes de la beta, porque guarda en la nube los movimientos de quien sincroniza.
5. **Dirección.** Funciona con la de GitHub Pages. Un dominio propio daría más confianza, pero no es indispensable para empezar.
6. **RUC.** No se usa en esta fase porque no se cobra. Antes de vender, consulta con un contador qué corresponde.
7. **Si CAJA ya está instalada** en un equipo y la conexión es muy lenta o no hay internet, al abrir esta página puede aparecer la aplicación. No afecta a visitantes nuevos. Corregirlo exige cambiar `sw.js`, que no toqué.

## Orden recomendado

1. Revisar la página y los textos.
2. Publicar y comprobarla en tu celular.
3. Empezar el [calendario](CALENDARIO.md).
4. Aprobar el aviso de privacidad antes del día 14.
