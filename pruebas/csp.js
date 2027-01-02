// node pruebas/csp.js      Vuelve a calcular las huellas de los <script> de index.html en su política de seguridad.
// node pruebas/csp.js --revisa      Solo comprueba: no escribe nada y termina con error si están viejas (para GitHub).
// Sin este paso, un script cambiado queda bloqueado y CAJA no abre. csp.test.js falla si se olvida.
const fs = require("fs"), path = require("path"), { createHash } = require("crypto"), F = path.join(__dirname, "..", "index.html");
const huellas = (t) => [...t.matchAll(/<!--[\s\S]*?-->|<script>([\s\S]*?)<\/script>/g)].filter((m) => m[1] !== undefined).map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
const politica = (t) => (t.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
const firma = (t) => { const a = politica(t); return a ? t.replace(a, () => a.replace(/'wasm-unsafe-eval'[^;]*/, () => ["'wasm-unsafe-eval'", ...huellas(t)].join(" "))) : t; };
module.exports = { huellas, politica, firma };
if (require.main === module) { const t = fs.readFileSync(F, "utf8"), n = firma(t);
  if (process.argv.includes("--revisa")) { const ok = !!politica(t) && n === t; console.log(ok ? "Las huellas están al día" : "ERROR: la política de index.html falta o tiene huellas viejas; CAJA no abriría. Ejecuta: node pruebas/csp.js"); process.exit(ok ? 0 : 1); }
  if (n !== t) fs.writeFileSync(F, n); console.log(n === t ? "Las huellas ya estaban al día" : "Huellas actualizadas", huellas(n).length); }
