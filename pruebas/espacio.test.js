// node --test pruebas/espacio.test.js      Si el equipo no deja guardar, CAJA lo dice
const { test } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
test("equipo sin espacio: avisa que lo último no se guardó y conserva lo anterior", async () => {
  const { s, u } = await C.servir(), b = await C.chromium.launch();
  try {
    const p = await C.equipo(b, u, C.nube()); await p.cuenta("Yape", 100); await p.gasto(3, "antes"); const aviso = () => p.evaluate(() => /lo último no se guardó/.test(document.body.innerText)); await p.waitForTimeout(900); A.ok(!(await aviso()));
    await p.evaluate(() => { let t = "x".repeat(1e6), i = 0; while (t.length) { try { localStorage.setItem("relleno" + i++, t); } catch (e) { t = t.slice(0, t.length >> 1); } } });
    await p.gasto(5, "despues"); await p.waitForTimeout(700); A.ok(await aviso()); A.match(await p.local(), /antes/); A.deepEqual(p.errores, []);
  } finally { await b.close(); s.close(); }
});
