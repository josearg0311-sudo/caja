# CAJA

Finanzas personales en forma de chat: una conversación por cuenta, vouchers con lectura automática del monto, estadísticas, PDF y Excel. Es una app web instalable (PWA) que funciona sin internet.

- Dirección: https://josearg0311-sudo.github.io/caja/
- Tus datos viven en tu equipo. Si entras con tu correo en **Sincronizar**, se guardan también en Supabase (con las fotos de los vouchers) y se comparten entre tus equipos.
- En este repositorio no hay datos ni secretos: la llave de Supabase que aparece en `index.html` es la pública del proyecto; la base de datos solo deja a cada usuario ver lo suyo.
- Al cambiar algo, sube el número de versión en `sw.js` (`caja-vNN`) para que los equipos instalados se actualicen.
- Si cambias un `<script>` de `index.html`, ejecuta `node pruebas/csp.js`; si no, el navegador lo bloquea y CAJA no abre. Detalle: `docs/CSP.md`.
- Página para mostrar CAJA: `conoce.html`. Sus pantallas se regeneran con `node pruebas/capturas.js`.
- Pruebas (necesitan `playwright` y `axe-core`; corren solas en cada PR; usan datos inventados y no salen a internet): `node --test pruebas/*.test.js`
- Diagnóstico y plan: `docs/DIAGNOSTICO.md`. Licencias: `docs/LICENCIA.md`. Las carpetas `docs/`, `pruebas/` y `saas-core/` no se publican en la web.
