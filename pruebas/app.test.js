// node --test pruebas/*.test.js      (necesita el paquete playwright con Chromium)
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });

test("CAJA", { concurrency: 4 }, async (t) => {
  const P = [];
  const caso = (n, f) => P.push(t.test(n, f));

  caso("primera vez: cuenta, primer gasto y saldo", async () => {
    const p = await C.equipo(b, u, C.nube()); await p.cuenta("Yape", 100); await p.gasto(20, "pan");
    const d = JSON.parse(await p.local()).data.principal; A.equal(d.cuentas[0].inicial, 100); A.equal(d.movs[0].monto, 20);
    await p.reload(); await p.waitForTimeout(500); A.match(await p.innerText("#home"), /80/); A.deepEqual(p.errores, []);
  });
  caso("ejemplo: se ve, se borra entero y no deja nada", async () => {
    const p = await C.equipo(b, u, C.nube()); await p.click("[data-pasos=ver]"); await p.waitForTimeout(800); A.match(await p.innerText("#home"), /datos de ejemplo/);
    await p.click("[data-pasos=borrar]"); await p.waitForTimeout(400); const v = await p.local(); A.ok(!v.includes("ejemplo") && !v.includes("Sueldo")); A.match(await p.innerText("#home"), /Bienvenido/); A.deepEqual(p.errores, []);
  });
  caso("el ejemplo no sube a la nube al entrar", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("BCP", 50); await p.goto(u + "?a=demo"); await p.waitForTimeout(1500); await p.entra("a@prueba.pe"); await p.waitForTimeout(1500);
    const f = JSON.stringify(n.filas["uid-a@prueba.pe"]); A.ok(f.includes("BCP")); A.ok(!f.includes("jemplo") && !f.includes("Sueldo")); A.deepEqual(p.errores, []);
  });
  caso("dos cuentas en un equipo no se mezclan, y cada una recupera lo suyo", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("Yape", 100); await p.gasto(20, "cosa-de-A"); await p.entra("a@prueba.pe"); await p.sale();
    A.ok(!(await p.local()).includes("cosa-de-A")); A.ok((await p.evaluate(() => localStorage.getItem("caja-v5-de-uid-a@prueba.pe"))).includes("cosa-de-A"), "al cerrar sesión los datos siguen en el equipo, aparte");
    await p.entra("b@prueba.pe"); await p.waitForTimeout(1500);
    A.ok(!JSON.stringify(n.filas["uid-b@prueba.pe"] || {}).includes("cosa-de-A")); A.ok(!(await p.innerText("#home")).includes("cosa-de-A"));
    await p.cuenta("Plin", 7); await p.gasto(3, "cosa-de-B"); await p.waitForTimeout(1800); await p.sale(); await p.entra("a@prueba.pe"); await p.waitForTimeout(1500);
    const a = JSON.stringify(n.filas["uid-a@prueba.pe"]); A.ok(a.includes("cosa-de-A") && !a.includes("cosa-de-B")); A.ok(JSON.stringify(n.filas["uid-b@prueba.pe"]).includes("cosa-de-B")); A.deepEqual(p.errores, []);
  });
  caso("sesión de una versión anterior: pregunta, aparta y permite recuperar", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("Yape", 100); await p.gasto(20, "de-antes"); await p.evaluate(() => localStorage.setItem("caja-v5-antes-desconectar", "{}"));
    p.mio = false; await p.entra("b@prueba.pe"); A.match(p.pregunto, /1 movimiento y 1 cuenta/); A.ok(!JSON.stringify(n.filas).includes("de-antes"));
    await p.menu("sincronizar"); await p.click("[data-sinc]"); await p.waitForTimeout(2200); A.ok(JSON.stringify(n.filas["uid-b@prueba.pe"]).includes("de-antes")); A.deepEqual(p.errores, []);
  });
  caso("la copia previa a restaurar y JSONBin tampoco pasan a la otra cuenta", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("Yape", 100); await p.entra("a@prueba.pe");
    await p.evaluate(() => localStorage.setItem("caja-pre-restore", JSON.stringify({ fecha: new Date().toISOString(), docs: { ajustes: { cuentas: [{ id: "c1", nombre: "COPIA-DE-A", inicial: 1, moneda: "PEN" }] } } })));
    await p.sale(); await p.evaluate(() => localStorage.setItem("caja-jsonbin", JSON.stringify({ key: "k", hdr: "X-Master-Key", bin: "de-A" }))); await p.reload(); await p.waitForTimeout(400);
    n.filas["uid-b@prueba.pe"] = { version: 1, datos: { docs: { ajustes: { cuentas: [{ id: "cb", nombre: "Plin", inicial: 7, moneda: "PEN" }] } } } }; await p.entra("b@prueba.pe");
    A.equal(await p.evaluate(() => localStorage.getItem("caja-pre-restore")), null); A.equal(await p.evaluate(() => localStorage.getItem("caja-jsonbin")), null); A.match(await p.innerText("#home"), /Plin/);
    await p.sale(); await p.entra("a@prueba.pe"); A.match(await p.evaluate(() => localStorage.getItem("caja-pre-restore") || ""), /COPIA-DE-A/, "vuelve con su dueño");
  });
  caso("dos equipos a la vez: se conservan los dos movimientos", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("Yape", 100); await p.entra("a@prueba.pe"); const q = await C.equipo(b, u, n); await q.entra("a@prueba.pe");
    await Promise.all([p.gasto(1, "uno"), q.gasto(2, "dos")]); await p.waitForTimeout(3500); const f = JSON.stringify(n.filas["uid-a@prueba.pe"]); A.ok(f.includes('"uno"') && f.includes('"dos"'));
  });
  caso("recuperar contraseña termina en CAJA y el token no queda en la URL", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.goto("about:blank"); await p.goto(u + "#access_token=TOK&type=recovery"); await p.waitForSelector("#cvA"); A.ok(!p.url().includes("TOK"));
    await p.fill("#cvA", "nueva-clave"); await p.fill("#cvB", "nueva-clave"); await p.click("#cvOk"); await p.waitForTimeout(400); A.deepEqual(n.clave, ["Bearer TOK", "nueva-clave"]); A.equal(await p.evaluate(() => localStorage.getItem("caja-supa")), null);
    await p.fill("#sbMail", "a@prueba.pe"); await p.click("#sbOlv"); await p.waitForTimeout(300); A.ok(n.pedidos.some((x) => x.includes("recover") && decodeURIComponent(x).endsWith("/caja/")));
  });
  caso("sin cobro (off): todo funciona y no se llama al servicio", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.menu("cuenta"); A.match(await p.innerText("#sheetBody"), /Acceso completo/); A.ok(!n.pedidos.some((x) => x.includes("/licencia")));
  });

  caso("PWA: abre sin internet y trae licencia.js", async () => {
    const p = await C.equipo(b, u, C.nube(), { sw: "allow" }); await p.evaluate(() => navigator.serviceWorker.ready); await p.cuenta("Yape", 9); await p.reload(); await p.waitForTimeout(500); await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(900);
    A.match(await p.innerText("#home"), /Yape/); A.ok(await p.evaluate(() => !!window.CajaLicencia));
  });
  await Promise.all(P);
});
