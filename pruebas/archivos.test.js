// node --test pruebas/*.test.js      OCR real (Tesseract local) con un voucher inventado, y exportación
const { test } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), C = require("./comun.js");
test("archivos", { concurrency: 2 }, async (t) => {
  const { s, u } = await C.servir(), b = await C.chromium.launch();
  await Promise.all([
    t.test("voucher: lee el monto, guarda la foto y queda tras recargar", async () => {
      const g = await b.newPage({ viewport: { width: 720, height: 1100 } }); await g.setContent('<body style="font:36px Arial;margin:60px;background:#fff;color:#111"><h1>¡Yapeaste!</h1><p style="font-size:96px;margin:30px 0"><b>S/ 37.50</b></p><p>Persona De Prueba</p><p>15 nov. 2026 - 04:20 p. m.</p><p>Nro. de operación 01234567</p>'); const img = await g.screenshot();
      const p = await C.equipo(b, u, C.nube()); await p.cuenta("Yape", 100);
      await p.setInputFiles("#vFile", { name: "voucher.png", mimeType: "image/png", buffer: img });
      await p.waitForFunction(() => [...document.querySelectorAll("#sheetBody input")].some((i) => /37\.5/.test(i.value)), null, { timeout: 30000 });
      await p.click("#vSave"); await p.waitForTimeout(900); await p.reload(); await p.waitForTimeout(600);
      const m = JSON.parse(await p.local()).data.principal.movs[0]; A.equal(m.monto, 37.5); A.ok(m.foto); A.deepEqual(p.errores, []);
    }),
    t.test("exporta PDF y Excel con contenido", async () => {
      const p = await C.equipo(b, u, C.nube()); await p.cuenta("Yape", 100); await p.gasto(20, "pan");
      for (const [n, firma] of [["PDF", "%PDF"], ["Excel", "PK"]]) {
        if (n === "Excel") await p.click("#chatBack");
        await p.menu("reportes"); await p.locator("#chat .opt", { hasText: n }).last().click(); await p.locator("#chat .opt", { hasText: "Este mes" }).last().click();
        const [d] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.locator("#chat .dl", { hasText: n === "PDF" ? ".pdf" : ".xlsx" }).last().click({ timeout: 15000 })]);
        const f = fs.readFileSync(await d.path()); A.equal(f.subarray(0, firma.length).toString(), firma); A.ok(f.length > 2000);
      }
      A.deepEqual(p.errores, []);
    }),
  ]);
  await b.close(); s.close();
});
