// Identidad de CAJA: medidas, referencias y ausencia de logos anteriores. Sin dependencias.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const R = path.join(__dirname, ".."), lee = (f) => fs.readFileSync(path.join(R, f)), txt = (f) => lee(f).toString(), sin = (u) => u.split("?")[0];
const png = (f) => { const b = lee(f); assert.equal(b.toString("latin1", 1, 4), "PNG", f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alfa: b[25] >= 4 }; };
const html = txt("index.html"), sw = txt("sw.js"), man = JSON.parse(txt("manifest.webmanifest"));
test("el manifiesto apunta a imágenes que existen y miden lo que dice", () => {
  const L = [...man.icons, ...man.screenshots, ...man.shortcuts.flatMap((s) => s.icons)]; assert.ok(L.length >= 11);
  for (const i of L) { const p = png(sin(i.src)); assert.equal(`${p.w}x${p.h}`, i.sizes, i.src); }
});
test("iPhone y Android recortable van sin transparencia", () => { for (const f of ["apple-touch-icon.png", ...man.icons.filter((i) => i.purpose === "maskable").map((i) => i.src)]) assert.equal(png(f).alfa, false, f); });
test("la notificación usa una silueta transparente", () => { const b = sw.match(/badge: "([^"]+)"/)[1]; assert.equal(b, "aviso-96.png"); assert.ok(png(b).alfa); });
test("todo lo que guarda el service worker existe", () => { const L = JSON.parse(sw.match(/const SHELL = (\[.*?\]);/)[1]); for (const f of L) assert.ok(fs.existsSync(path.join(R, f === "./" ? "index.html" : f)), f); });
test("las imágenes de marca de index.html existen", () => { const L = [...html.matchAll(/(?:href|src)="((?:icon|favicon|apple|logo)[^"]*)"|fetch\("((?:icon|logo)[^"]*)"/g)].map((m) => sin(m[1] || m[2])); assert.ok(L.length >= 7); for (const f of L) assert.ok(fs.existsSync(path.join(R, f)), f); });
test("no quedan logos anteriores ni archivos de marca sin uso", () => {
  const F = fs.readdirSync(R).filter((f) => /^(icon|favicon|apple-touch|logo|aviso)[-.\w]*\.(png|svg)$/.test(f)); const usos = html + sw + txt("manifest.webmanifest");
  for (const f of F) { assert.doesNotMatch(f, /-n(3|5|11|12)\./); assert.ok(usos.includes(f), "sin uso: " + f); }
});
test("el nombre es CAJA y el kit está completo", () => { assert.equal(man.short_name, "CAJA"); assert.match(html, /<title>CAJA<\/title>/); assert.match(html, /<\/span><b>CAJA<\/b><i>/); assert.equal(fs.readdirSync(path.join(R, "docs/marca/kit")).length, 22); });
