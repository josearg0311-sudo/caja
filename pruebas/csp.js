// node pruebas/csp.js      Vuelve a calcular las huellas de los <script> de index.html en su política de seguridad.
// node pruebas/csp.js --revisa      Solo comprueba: no escribe nada y termina con error si algo falla (lo usa publicar.yml).
// Sin este paso, un script cambiado queda bloqueado y CAJA no abre. csp.test.js falla si se olvida.
const fs = require("fs"), path = require("path"), { createHash } = require("crypto"), F = path.join(__dirname, "..", "index.html");
const huellas = (t) => [...t.matchAll(/<!--[\s\S]*?-->|<script>([\s\S]*?)<\/script>/g)].filter((m) => m[1] !== undefined).map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
const politica = (t) => (t.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
const firma = (t) => { const a = politica(t); return a ? t.replace(a, () => a.replace(/'wasm-unsafe-eval'[^;]*/, () => ["'wasm-unsafe-eval'", ...huellas(t)].join(" "))) : t; };
// Lo que impide publicar. Devuelve la lista de fallos (vacía = bien); no escribe nada.
function fallos(t, conoce) {
  const mal = [], metas = (x) => x.match(/<meta[^>]*Content-Security-Policy[^>]*>/gi) || [], dirs = (c) => c.split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0]);
  const ver = (x) => x.replace(/<!--[\s\S]*?-->|(<script[^>]*>)[\s\S]*?<\/script>/gi, (_, s) => s || "");      // lo que el navegador ve: sin comentarios ni el código de los scripts
  const v = ver(t), m = metas(v), c = m.length === 1 ? politica(m[0]) : "";
  if (!c) mal.push(m.length > 1 ? "index.html tiene más de una política" : "index.html no tiene una política activa");
  else {
    const D = dirs(c), i = v.indexOf(m[0]), d = (n) => D.filter((x) => x[0] === n).map((x) => x.slice(1).join(" ")).join(" | ");
    if (v.slice(0, i).search(/<(script|link|style|body)\b/i) >= 0) mal.push("la política va antes de cualquier script, estilo o enlace");
    for (const n of ["default-src", "object-src", "base-uri", "form-action", "frame-src"]) if (d(n) !== "'none'") mal.push(`${n} debe ser 'none'`);
    if (d("script-src") !== ["'self'", "'wasm-unsafe-eval'", ...huellas(t)].join(" ")) mal.push("script-src no coincide con los scripts: huellas viejas o permisos de más");
    if (D.some((x) => /^script-src-/.test(x[0]))) mal.push("no se admite script-src-elem ni script-src-attr");
  }
  for (const s of v.match(/<script[^>]*>/gi) || []) if (s !== "<script>" && !/^<script src="[\w./-]+\.js">$/.test(s)) mal.push("script que la política no cubre: " + s);
  const k = ver(conoce), n = metas(k); if (n.length !== 1 || !dirs(politica(n[0])).some((x) => x.join(" ") === "default-src 'none'") || /script-src/.test(n[0]) || /<script/i.test(k)) mal.push("conoce.html debe tener su política, default-src 'none' y ningún script");
  return mal;
}
module.exports = { huellas, politica, firma, fallos };
if (require.main === module) { const t = fs.readFileSync(F, "utf8"), n = firma(t);
  if (process.argv.includes("--revisa")) { const mal = fallos(t, fs.readFileSync(path.join(path.dirname(F), "conoce.html"), "utf8")); for (const x of mal) console.log("ERROR: " + x); console.log(mal.length ? "No se puede publicar. Si solo cambió un script, ejecuta: node pruebas/csp.js" : "La política está completa y las huellas están al día"); process.exit(mal.length ? 1 : 0); }
  if (n !== t) fs.writeFileSync(F, n); console.log(n === t ? "Las huellas ya estaban al día" : "Huellas actualizadas", huellas(n).length); }
