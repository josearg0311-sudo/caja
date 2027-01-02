// node --test pruebas/vouchers.test.js      Cerrar un voucher sin registrarlo suelta el lector: el siguiente abre, nada se registra solo y nada se duplica
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; const PDF = {}, IMG = {}; let LISTA;
before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); const g = await b.newPage({ viewport: { width: 720, height: 1000 } });
  for (const [i, m] of ["11.50", "22.50", "33.50", "44.50", "55.50", "66.50"].entries()) { await g.setContent(`<body style="font:36px Arial;margin:60px;background:#fff"><h1>¡Yapeaste!</h1><p style="font-size:96px;margin:30px 0"><b>S/ ${m}</b></p><p>Persona De Prueba</p><p>15 nov. 2026 - 04:20 p. m.</p><p>Nro. de operación 0123456${i}</p>`); PDF[m] = { name: m + ".pdf", mimeType: "application/pdf", buffer: await g.pdf() }; if (i < 3) IMG[m] = { name: m + ".png", mimeType: "image/png", buffer: await g.screenshot() }; }
  await g.setContent(`<body style="font:34px Arial;margin:40px;background:#fff"><h2>Movimientos</h2>${[["Bodega Lima", "12.50"], ["Farmacia Sol", "20.00"], ["Taxi Norte", "15.30"], ["Panaderia Luz", "8.40"]].map(([n, m]) => `<div style="display:flex;justify-content:space-between;margin:44px 0"><span>${n}<br><small style="font-size:26px">15 nov. 2026 - 04:20 p. m.</small></span><b>- S/ ${m}</b></div>`).join("")}`); LISTA = { name: "lista.png", mimeType: "image/png", buffer: await g.screenshot() }; await g.close(); });
after(async () => { await b.close(); s.close(); });
const espera = async (f) => { for (let i = 0; i < 80; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
async function nuevo(o = {}) {
  const n = C.nube(), c = await C.equipo(b, u, n, o), p = c; p.n = n; await p.context().addInitScript(() => { const W = window.Worker; window.__w = 0; window.Worker = class extends W { constructor(x, y) { super(x, y); if (String(x).startsWith("blob:")) window.__w++; } }; });
  if (!o.sinCuenta) await p.cuenta("Yape", 100); await p.waitForTimeout(400); await p.reload(); await p.waitForSelector("#home > *", { state: "attached" }); await p.waitForTimeout(400);
  p.sube = (...f) => p.setInputFiles("#vFile", f); p.lee = async (m, ms = 30000) => { await p.waitForFunction((x) => { const i = document.getElementById("vMonto"); return i && i.value === x && !document.getElementById("sheet").hidden && document.getElementById("sheet").classList.contains("open"); }, m, { timeout: ms }); };
  p.movs = () => p.evaluate(() => { const r = JSON.parse(localStorage.getItem("caja-sync-cache") || "null"), l = JSON.parse(localStorage.getItem("caja-v5") || "null"); return (localStorage.getItem("caja-supa") && r ? Object.values({ ...r.docs, ...Object.fromEntries(r.pending.map((x) => [x.id, x.v])) }).filter((x) => x && x.kind === "mov") : l ? l.data.principal.movs : []).map((m) => m.monto).sort((a, z) => a - z); });
  p.fotos = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("caja-fotos"); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("fotos")) return d.close(), ok(0); const q = d.transaction("fotos").objectStore("fotos").count(); q.onsuccess = () => { d.close(); ok(q.result); }; }; }));
  p.cerrada = () => espera(() => p.evaluate(() => document.getElementById("sheet").hidden)); p.x = () => p.evaluate(() => document.getElementById("sheetX").click()); p.registra = async () => { await p.evaluate(() => document.getElementById("vSave").click()); await p.waitForTimeout(900); }; return p;
}
const CIERRES = { "la X": (p) => p.click("#sheetX"), "tocar fuera": (p) => p.evaluate(() => document.getElementById("scrim").click()), Escape: (p) => p.keyboard.press("Escape"), "«atrás» del celular": async (p) => { await p.waitForTimeout(500); await p.evaluate(() => history.back()); }, Cancelar: (p) => p.evaluate(() => document.getElementById("vSkip").click()) };

test("cerrar vouchers", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f, o) => P.push(t.test(n, async () => { const p = await nuevo(o); try { await f(p); A.deepEqual(p.errores, []); } finally { await p.context().close(); } }));
  for (const [k, cierra] of Object.entries(CIERRES)) caso(`cerrar con ${k}: no registra nada, y el segundo abre enseguida`, async (p) => {
    await p.sube(PDF["11.50"]); await p.lee("11.50"); await cierra(p); A.ok(await p.cerrada(), "se cierra"); await p.waitForTimeout(500); A.ok(await p.cerrada()); A.deepEqual(await p.movs(), []); A.equal(await p.fotos(), 0, "no deja la foto guardada");
    await p.sube(PDF["22.50"]); await p.lee("22.50", 8000); A.doesNotMatch(await p.innerText("#sheetTitle"), / de /); A.deepEqual(await p.movs(), []);
  });
  caso("el segundo se sube en el mismo instante en que se cierra el primero", async (p) => {
    await p.sube(PDF["11.50"]); await p.lee("11.50"); await p.evaluate(() => document.getElementById("sheetX").click()); await p.sube(PDF["22.50"]); await p.lee("22.50", 8000); await p.waitForTimeout(600); await p.lee("22.50", 1000); A.doesNotMatch(await p.innerText("#sheetTitle"), / de /); await p.x(); A.ok(await p.cerrada()); await p.waitForTimeout(500); A.ok(await p.cerrada(), "no se vuelve a abrir solo"); A.deepEqual(await p.movs(), []);
  });
  caso("cancelar cinco seguidos y registrar el sexto: un solo movimiento, también tras recargar", async (p) => {
    for (const m of ["11.50", "22.50", "33.50", "44.50", "55.50"]) { await p.sube(PDF[m]); await p.lee(m, 8000); await p.x(); await p.cerrada(); } A.deepEqual(await p.movs(), []); await p.sube(PDF["66.50"]); await p.lee("66.50", 8000); await p.registra(); A.deepEqual(await p.movs(), [66.5]); A.equal(await p.fotos(), 1); await p.reload(); await p.waitForTimeout(700); A.deepEqual(await p.movs(), [66.5]);
  });
  caso("cerrar y volver a abrir el mismo voucher, y registrarlo una vez", async (p) => { for (let i = 0; i < 3; i++) { await p.sube(PDF["11.50"]); await p.lee("11.50", 8000); if (i < 2) { await p.x(); await p.cerrada(); } } await p.registra(); A.deepEqual(await p.movs(), [11.5]); });
  caso("tres a la vez: la X deja el actual y sigue con el próximo, sin saltarse ninguno", async (p) => {
    await p.sube(PDF["11.50"], PDF["22.50"], PDF["33.50"]); await p.lee("11.50"); A.match(await p.innerText("#sheetTitle"), /1 de 3/); await p.x(); await p.lee("22.50", 8000); A.match(await p.innerText("#sheetTitle"), /2 de 3/); await p.registra(); await p.lee("33.50", 8000); await p.x(); A.ok(await p.cerrada()); A.deepEqual(await p.movs(), [22.5]); await p.sube(PDF["44.50"]); await p.lee("44.50", 8000);
  });
  caso("cerrar justo mientras se está guardando: queda registrado una vez y no se salta el siguiente", async (p) => {
    await p.sube(PDF["11.50"], PDF["22.50"], PDF["33.50"]); await p.lee("11.50"); await p.evaluate(() => { document.getElementById("vSave").click(); document.getElementById("sheetX").click(); }); await p.lee("22.50", 8000); await p.waitForTimeout(900); await p.lee("22.50", 1000); A.deepEqual(await p.movs(), [11.5]); await p.x(); await p.lee("33.50", 8000); A.deepEqual(await p.movs(), [11.5]);
  });
  for (const o of [{}, { sinCuenta: true }]) caso(`tocar Registrar tres veces seguidas ${o.sinCuenta ? "sin ninguna cuenta creada" : ""}: un solo movimiento`, async (p) => { await p.sube(PDF["11.50"]); await p.lee("11.50"); await p.evaluate(() => { const x = document.getElementById("vSave"); x.click(); x.click(); x.click(); }); await p.waitForTimeout(1200); A.deepEqual(await p.movs(), [11.5]); }, o);
  caso("si el guardado falla después de cerrar, lo avisa y no toca el voucher siguiente", async (p) => {
    await p.sube(PDF["11.50"], PDF["22.50"]); await p.lee("11.50"); await p.evaluate(() => { const f = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (...a) { if (!n++) throw new Error("sin espacio"); return f.apply(this, a); }; document.getElementById("vSave").click(); document.getElementById("sheetX").click(); }); await p.lee("22.50", 8000); A.match(await p.innerText("#toast"), /no se registró/); A.equal(await p.innerText("#vMsg"), ""); A.ok(await p.isEnabled("#vSave")); A.deepEqual(await p.movs(), []); await p.registra(); A.deepEqual(await p.movs(), [22.5]);
  });
  caso("lo ya registrado no cambia al cancelar otros, tampoco en la nube", async (p) => {
    await p.gasto(7, "pan"); await p.entra("ana@prueba.pe"); const d = () => p.n.filas["uid-ana@prueba.pe"].datos.docs, a = JSON.stringify(d()); for (const m of ["11.50", "22.50"]) { await p.sube(PDF[m]); await p.lee(m, 8000); await p.x(); await p.cerrada(); } await p.waitForTimeout(2000); A.equal(JSON.stringify(d()), a); await p.sube(PDF["33.50"]); await p.lee("33.50", 8000); await p.registra(); A.ok(await espera(() => JSON.stringify(d()).includes("33.5"))); A.deepEqual(Object.values(d()).filter((x) => x.kind === "mov").map((x) => x.monto).sort((x, y) => x - y), [7, 33.5]);
  });
  caso("cerrar mientras todavía lee la foto: el siguiente lee su propio monto, con un solo lector", async (p) => {
    await p.sube(IMG["11.50"]); await p.waitForSelector("#vRead"); await p.waitForTimeout(700); await p.x(); await p.sube(IMG["22.50"]); await p.waitForTimeout(900); await p.x(); await p.sube(IMG["33.50"]); await p.lee("33.50"); A.equal(await p.evaluate(() => window.__w), 1, "un solo proceso de lectura"); await p.registra(); A.deepEqual(await p.movs(), [33.5]);
  });
  caso("captura con varios movimientos: cerrarla con la X no registra ninguno y el siguiente abre", async (p) => {
    await p.sube(LISTA); await p.waitForSelector("#vlGo", { timeout: 30000 }); await p.click("#sheetX"); A.ok(await p.cerrada()); A.deepEqual(await p.movs(), []); await p.sube(PDF["22.50"]); await p.lee("22.50", 8000); await p.registra(); A.deepEqual(await p.movs(), [22.5]);
  });
  caso("sin internet: cancelar una foto, leer otra y registrarla", async (p) => {
    await p.evaluate(() => navigator.serviceWorker.ready); await p.sube(IMG["11.50"]); await p.lee("11.50"); await p.x(); await p.cerrada(); await p.waitForTimeout(700); await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(900);
    await p.sube(IMG["11.50"]); await p.lee("11.50"); await p.x(); await p.cerrada(); await p.sube(IMG["22.50"]); await p.lee("22.50"); await p.registra(); A.deepEqual(await p.movs(), [22.5]); await p.reload(); await p.waitForTimeout(700); A.deepEqual(await p.movs(), [22.5]);
  }, { sw: "allow" });
  await Promise.all(P);
});
