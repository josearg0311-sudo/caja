# Política de seguridad de contenido (CSP)

Está en una etiqueta `<meta>` al inicio de `index.html` y de `conoce.html`. Le dice al navegador qué puede cargar la página; lo demás queda bloqueado.

## Al cambiar código

Los `<script>` escritos dentro de `index.html` se autorizan por su huella (SHA-256). Si cambia una sola letra de uno, hay que recalcularlas:

    node pruebas/csp.js

**Si se olvida, el navegador bloquea ese script y CAJA no abre.** `pruebas/csp.test.js` lo detecta. También hace falta después de unir ramas que toquen `index.html`, aunque Git no marque conflicto.

## Permisos de `index.html`

| Directiva | Permite | Por qué |
|---|---|---|
| `default-src 'none'` | Nada | Lo que no está en la lista se bloquea |
| `script-src 'self'` + 3 huellas | `licencia.js`, `lib/` y los tres scripts del archivo | Sin `'unsafe-inline'`, sin `'unsafe-eval'` y sin sitios externos |
| `script-src 'wasm-unsafe-eval'` | Compilar WebAssembly | Lo necesita el lector de vouchers (Tesseract). No permite `eval` |
| `worker-src 'self' blob:` | Service worker, lector de PDF y lector de vouchers | Tesseract arranca su proceso desde un `blob:` que carga `lib/ocr/worker.min.js` |
| `connect-src 'self' data: blob:` | Archivos propios y fotos en memoria | Las fotos de un respaldo llegan como `data:` y se leen con `fetch` |
| `connect-src` Supabase | `cuwrdlynglhyoidmawcb.supabase.co` | Sesión, datos y fotos |
| `connect-src` JSONBin | `api.jsonbin.io` | Sincronización antigua, todavía disponible |
| `connect-src` tipo de cambio | `open.er-api.com` | Dólar del día |
| `img-src 'self' data: blob:` | Iconos y fotos | Las fotos se muestran desde la memoria del equipo |
| `style-src 'self' 'unsafe-inline'` | Estilos dentro de la página | La interfaz usa atributos `style="…"`, que no se pueden autorizar por huella sin reescribirla |
| `style-src` / `font-src` de Google | `fonts.googleapis.com`, `fonts.gstatic.com` | Letras DM Sans y Anton |
| `manifest-src 'self'` | Instalación como app | |
| `base-uri`, `form-action`, `object-src`, `frame-src` `'none'` | Nada | CAJA no los usa |

`conoce.html` no tiene scripts: solo permite sus imágenes, su letra y sus estilos.

Al activar el servicio de licencias, su dominio debe agregarse a `connect-src`.

## Lo que esta política no cubre

- **Cabeceras:** GitHub Pages no permite configurarlas. En una etiqueta `<meta>` el navegador ignora `frame-ancestors` (que otra página muestre CAJA dentro de un marco), `sandbox` y los avisos de bloqueo (`report-uri`, `report-to`). Tampoco se puede usar el modo de solo observar.
- **Otras cabeceras:** `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy` tampoco se pueden enviar.
- **Mismo dominio:** `'self'` es todo `josearg0311-sudo.github.io`, que CAJA comparte con las demás aplicaciones. La política no aísla a CAJA de ellas.
- **Service worker y procesos cargados por dirección:** no heredan la política de la página. Solo usan archivos propios.
- **Destinos permitidos:** código malicioso que lograra ejecutarse podría enviar datos a los servicios de la lista, como JSONBin.
- **Navegadores antiguos:** sin soporte de `'wasm-unsafe-eval'` el lector de vouchers puede no funcionar; los datos se completan a mano.

## Comprobación automática en GitHub (propuesta, sin activar)

Ya existe: `pruebas.yml` ejecuta `csp.test.js` en cada PR. Falta: `publicar.yml` publica desde `main` sin comprobar nada, y dos PR correctos por separado pueden dejar huellas viejas al unirse.

Propuesta mínima: un paso en `publicar.yml`, entre `actions/checkout` y «Dejarlo en la rama gh-pages». Solo lee; si falla, no se publica y sigue en línea la versión anterior.

```yaml
      - name: Comprobar la política de seguridad
        run: node pruebas/csp.js --revisa
```

No necesita instalar nada, ni secretos, ni permisos nuevos. Debe entrar junto con la CSP o después: sin `pruebas/csp.js` en `main`, el paso detendría toda publicación.

## Librerías

Todas vienen en `lib/` y no hay descarga alternativa. Si falta una, CAJA lo dice y se puede seguir a mano. `loadScript` rechaza cualquier dirección fuera de `lib/`.
