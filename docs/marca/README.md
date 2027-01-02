# Marca de CAJA

El nombre es **CAJA**, siempre en mayúsculas. El logo es una bóveda verde oscuro entreabierta a 37°, con una C de acero cepillado, rueda de combinación, bisagras doradas, escudo y luz dorada en el interior.

`kit/` guarda los 22 archivos aprobados. No se editan: los de la aplicación salen de ahí.

| En la aplicación | Sale de | Uso |
|---|---|---|
| `icon-512.png`, `icon-192.png`, `icon-96.png` | `android-icono-512.png`, `android-icono-192.png` | Ícono instalado, accesos directos, notificaciones |
| `icon-maskable-512-n13.png`, `icon-maskable-192-n13.png` | `android-maskable-*.png` | Android, con recorte del sistema |
| `apple-touch-icon.png` | `iphone-180.png` | iPhone |
| `favicon-16.png`, `favicon-32.png`, `favicon-48.png` | los mismos | Pestaña |
| `icon.svg` | `caja-simbolo.svg` | Pestaña y encabezado; a 16 px oculta bisagras y rueda |
| `logo-192.png` | `caja-simplificado-transparente.png` | PDF, Excel e imagen del estado de cuenta |
| `aviso-96.png` | `android-notificacion-96.png` | Símbolo de la barra de estado en Android |
| Apertura, dentro de `index.html` | mismo modelo 3D, `fuente/aper.py` | Bóveda y 12 cuadros de la rueda |

## Qué versión usar
- Más de 96 px: logo principal.
- De 48 a 96 px: logo simplificado.
- De 16 a 48 px: símbolo plano. No lleva escudo porque tapa la C.
- Una sola tinta: `caja-una-tinta-blanco.svg` o `caja-una-tinta-verde.svg`.

## Colores y letra
- Verde de pantalla `#071a11`, verde de ícono y apertura `#0c3a29`, dorado `#e2c480`, crema `#f4f1e6`.
- Letra Geist, peso 600, espaciado −0.035 em.

## Al cambiar un ícono
Sube `?v=` en `index.html` y `manifest.webmanifest`, la versión `caja-vNN` en `sw.js` y el número `-nNN` de los íconos recortables. Así los celulares descargan el nuevo.

`fuente/` tiene el modelo y los guiones (Blender para Python 5.3, Pillow y Playwright).
