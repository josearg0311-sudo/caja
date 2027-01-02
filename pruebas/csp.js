// node pruebas/csp.js      Vuelve a calcular las huellas de los <script> de index.html en su política de seguridad.
// Sin este paso, un script cambiado queda bloqueado y CAJA no abre. csp.test.js falla si se olvida.
const fs = require("fs"), path = require("path"), { createHash } = require("crypto"), F = path.join(__dirname, "..", "index.html");
const huellas = (t) => [...t.matchAll(/<!--[\s\S]*?-->|<script>([\s\S]*?)<\/script>/g)].filter((m) => m[1] !== undefined).map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
const politica = (t) => (t.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
const firma = (t) => { const a = politica(t); return a ? t.replace(a, () => a.replace(/'wasm-unsafe-eval'[^;]*/, () => ["'wasm-unsafe-eval'", ...huellas(t)].join(" "))) : t; };
module.exports = { huellas, politica, firma };
if (require.main === module) { const t = fs.readFileSync(F, "utf8"), n = firma(t); if (n !== t) fs.writeFileSync(F, n); console.log(n === t ? "Las huellas ya estaban al día" : "Huellas actualizadas", huellas(n).length); }
