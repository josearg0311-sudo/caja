// node --test pruebas/presentacion-videos.test.js   Los videos y portadas de TikTok coinciden con la demostración de presentacion/. Datos ficticios.
const { test } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), path = require("path"), D = path.join(__dirname, "../docs/prelanzamiento"), { V, graba } = require(path.join(D, "fuente/videos.js")), lee = (f) => fs.readFileSync(path.join(D, f), "utf8");
test("los tres videos: cada cifra y texto sale en la demostración actual y la hoja cabe completa", async () => { A.equal(Object.keys(V).length, 3); await graba(true); });
test("si una cifra deja de coincidir, no se graba", async () => { const p = V["tiktok-1-cuanto-puedo-gastar"][0], v = p[4]; p[4] = ["Hoy puedes gastar S/ 99.99"]; try { await A.rejects(graba(true), /no muestra «Hoy puedes gastar S\/ 99\.99»/); } finally { p[4] = v; } });
test("los archivos existen: MP4 de 1080×1920, sin sonido y de menos de 25 segundos", () => {
  for (const n of Object.keys(V)) {
    const b = fs.readFileSync(path.join(D, "videos", n + ".mp4")), i = b.indexOf("mvhd"), k = b.indexOf("avc1", b.indexOf("stsd")); A.equal(b.toString("latin1", 4, 8), "ftyp", n); const seg = b.readUInt32BE(i + 20) / b.readUInt32BE(i + 16); A.ok(seg > 15 && seg < 25, n + ": " + seg);
    A.deepEqual([b.readUInt16BE(k + 28), b.readUInt16BE(k + 30)], [1080, 1920], n); A.equal(b.indexOf("mp4a"), -1, n); const dicho = V[n].reduce((s, [t, , q, x]) => s + t + (q && !x ? .22 : 0), 0); A.ok(Math.abs(seg - dicho) < .5, `${n}: dura ${seg} y el guion suma ${dicho}`);
  }
});
test("los guiones nombran las mismas cifras que los videos", () => { const c = lee("CONTENIDO.md"), g = c.slice(c.indexOf("## 3 guiones"), c.indexOf("## 5 propuestas")); for (const x of ["S/ 41.16", "S/ 18.50", "S/ 22.66", "S/ 1.34", "pagué 18 de menú con Yape", "cobré 50 por una clase"]) A.ok(g.includes(x), x); });
