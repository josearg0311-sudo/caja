// node --test pruebas/pdf.test.js      Los vouchers en PDF se leen con la ejecución de código del lector apagada (CVE-2024-4367)
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
test("un voucher en PDF se lee, sin permitir código dentro del PDF y sin salir a internet", async () => {
  const g = await b.newPage(); await g.setContent('<body style="font:24px Arial"><h1>¡Yapeaste!</h1><p>S/ 37.50</p><p>Persona Uno</p><p>15 nov. 2026 - 04:20 p. m.</p><p>Nro. de operación 01234567</p>'); const pdf = await g.pdf(); await g.close();
  const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("Yape", 100);
  await p.evaluate(() => { let real; Object.defineProperty(window, "pdfjsLib", { configurable: true, get: () => real, set: (v) => { real = Object.create(v, { getDocument: { value: (o) => { window.__pdf = o.isEvalSupported; return v.getDocument(o); } } }); } }); });
  await p.setInputFiles("#vFile", { name: "v.pdf", mimeType: "application/pdf", buffer: pdf }); await p.waitForFunction(() => [...document.querySelectorAll("#sheetBody input")].some((i) => +i.value === 37.5), null, { timeout: 40000 });
  A.equal(await p.evaluate(() => window.__pdf), false); A.deepEqual(n.pedidos.filter((x) => /jsdelivr/.test(x)), []); A.deepEqual(p.errores, []);
});
