// node --test pruebas/respaldos.test.js      Un respaldo vacío, dañado o inválido nunca reemplaza datos, y siempre queda la copia anterior
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const ANA = "ana@prueba.pe", U = "uid-" + ANA, T = 1798800000000, mov = (o = {}) => ({ kind: "mov", ts: T, tipo: "out", monto: 9, desc: "nuevo", cat: "Comida", texto: "", cuenta: "c1", ...o }), AJ = { cuentas: [{ id: "c1", nombre: "BCP", inicial: 200, moneda: "PEN" }], metas: [], limites: {}, fijos: [] };
const R = (docs, o = {}) => JSON.stringify({ app: "CAJA", version: 1, fecha: "2027-01-01T12:00:00.000Z", docs, ...o }), bueno = R({ ajustes: AJ, [`m${T}-aa`]: mov() });
const sube = async (p, txt) => { await p.setInputFiles("#bkFile", { name: "r.json", mimeType: "application/json", buffer: Buffer.from(txt) }); await p.waitForTimeout(250); return p.innerText("#bkMsg"); }, previa = (p) => p.evaluate(() => localStorage.getItem("caja-pre-restore"));
const llena = (p) => p.evaluate(() => { let x = "x".repeat(1e6); for (let i = 0; x.length; ) { try { localStorage.setItem("relleno" + i, x); i++; } catch (e) { x = x.slice(0, Math.floor(x.length / 2)); } } });
const MALOS = [
  ["vacío del todo", "", /archivo está vacío/], ["sin nada adentro", R({}), /respaldo está vacío/], ["con cuentas y movimientos en cero", R({ ajustes: { cuentas: [], metas: [], limites: {}, fijos: [] }, tc: { valor: 3.7 } }), /respaldo está vacío/],
  ["cortado a la mitad", bueno.slice(0, -40), /dañado o incompleto/], ["de otra aplicación", '{"app":"OTRA","docs":{"a":1}}', /no es un respaldo de CAJA/], ["que no es JSON", "hola", /no es un respaldo de CAJA/], ["con docs en lista", R([]), /no trae datos/], ["de una versión futura", R({ ajustes: AJ }, { version: 9 }), /versión de CAJA que esta no conoce/],
  ["con un monto en texto", R({ ajustes: AJ, m1: mov({ monto: "9" }) }), /1 dato no es válido \(m1\)/], ["con un monto negativo", R({ ajustes: AJ, m1: mov({ monto: -9 }) }), /m1/], ["sin fecha en un movimiento", R({ ajustes: AJ, m1: mov({ ts: null }) }), /m1/], ["con un tipo desconocido", R({ ajustes: AJ, m1: mov({ tipo: "xx" }) }), /m1/], ["con un movimiento nulo", R({ ajustes: AJ, m1: null }), /m1/],
  ["con una transferencia sin destino", R({ ajustes: AJ, m1: mov({ tipo: "tr", desde: "c1" }) }), /m1/], ["con un saldo inicial en texto", R({ ajustes: { ...AJ, cuentas: [{ id: "c1", nombre: "BCP", inicial: "200" }] } }), /ajustes/], ["con cuentas repetidas", R({ ajustes: { ...AJ, cuentas: [AJ.cuentas[0], AJ.cuentas[0]] } }), /ajustes/], ["con datos desconocidos", R({ ajustes: AJ, raro: { a: 1 } }), /raro/], ["con un recuento que falta", R({ ajustes: AJ, m1: mov({ libro: "l9" }) }), /recuento que no aparece/],
];
test("respaldos", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, async () => { const w = C.nube(), p = await C.equipo(b, u, w); try { await f(w, p); A.deepEqual(p.errores, []); } finally { await p.context().close(); } }));
  for (const nube of [false, true]) caso(`${MALOS.length} respaldos inválidos ${nube ? "con sesión" : "sin sesión"}: explica por qué y no cambia nada`, async (n, p) => {
    await p.cuenta("Yape", 100); await p.gasto(20, "mio"); if (nube) await p.entra(ANA); await p.waitForTimeout(1500); const foto = async () => JSON.stringify([await p.local(), n.filas, await p.innerText("#home")]), a = await foto(); await p.menu("respaldo");
    for (const [nombre, txt, re] of MALOS) { const m = await sube(p, txt); A.match(m, /No se restauró nada/, nombre); A.match(m, re, nombre); A.match(m, /siguen como estaban/, nombre); A.equal(await p.locator("#bkGo").count(), 0, nombre); }
    A.equal(await foto(), a); A.equal(await previa(p), null); await p.reload(); await p.waitForTimeout(700); A.match(await p.innerText("#home"), /Yape/);
  });
  caso("arrastrar un respaldo cortado explica el error, no lo lee como lista de gastos", async (n, p) => {
    await p.cuenta("Yape", 100); const a = await p.local(); await p.evaluate((x) => { const d = new DataTransfer(); d.items.add(new File([x], "r.json", { type: "application/json" })); for (const e of ["dragenter", "dragover", "drop"]) (document.getElementById("chat") || document.body).dispatchEvent(new DragEvent(e, { bubbles: true, cancelable: true, dataTransfer: d })); }, bueno.slice(0, -30)); await p.waitForTimeout(700); A.match(await p.innerText("#sheetBody"), /dañado o incompleto/); A.equal(await p.local(), a);
  });
  for (const nube of [false, true]) caso(`uno válido ${nube ? "con sesión" : "sin sesión"}: reemplaza, y se vuelve a los datos de antes`, async (n, p) => {
    await p.cuenta("Yape", 100); await p.gasto(20, "mio"); if (nube) await p.entra(ANA); const todo = async () => (nube ? JSON.stringify(n.filas[U].datos.docs) : await p.local()), a = JSON.parse(await todo()); await p.menu("respaldo"); A.match(await sube(p, bueno), /1 de enero de 2027 con 1 movimientos[\s\S]*Ahora tienes 1/); await p.click("#bkGo"); await p.waitForTimeout(2500);
    A.match(await todo(), /nuevo/); A.doesNotMatch(await todo(), /mio/); A.match(await previa(p), /mio/); await p.menu("respaldo"); await p.click("#bkUndo"); await p.click("#bkUndo"); await p.waitForTimeout(2500); const d = JSON.parse(await todo()); if (nube) A.deepEqual(d, a); else A.deepEqual(d.data.principal, a.data.principal);
  });
  caso("dos recuentos y un respaldo que no los trae: al volver atrás regresan los dos, también en la cuenta", async (n, p) => {
    const d = { libros: { lista: [{ id: "principal", nombre: "Casa" }, { id: "l2", nombre: "Negocio" }] }, ajustes: AJ, "ajustes-l2": { ...AJ, cuentas: [{ id: "c2", nombre: "Caja chica", inicial: 50, moneda: "PEN" }] }, [`m${T}-aa`]: mov({ desc: "casa" }), [`m${T}-bb`]: mov({ desc: "negocio", cuenta: "c2", libro: "l2" }) }; n.filas[U] = { version: 1, datos: { app: "CAJA", w: "x", docs: structuredClone(d) } };
    await p.entra(ANA); await p.menu("respaldo"); await sube(p, bueno); await p.click("#bkGo"); await p.waitForTimeout(2500); A.ok(!n.filas[U].datos.docs.libros); await p.menu("respaldo"); await p.click("#bkUndo"); await p.click("#bkUndo"); await p.waitForTimeout(2500); A.deepEqual(n.filas[U].datos.docs, d);
  });
  caso("sin espacio para la copia anterior no reemplaza nada", async (n, p) => {
    await p.cuenta("Yape", 100); await p.gasto(20, "mio"); const a = await p.local(); await llena(p); await p.menu("respaldo"); await sube(p, bueno); await p.click("#bkGo"); await p.waitForTimeout(700); A.match(await p.innerText("#bkMsg"), /no hay espacio[\s\S]*siguen como estaban/); A.equal(await p.local(), a); A.match(await p.innerText("#home"), /Yape/);
  });
  caso("respaldo antiguo sin fecha, con una cuenta que falta y una foto dañada: avisa y deja elegir", async (n, p) => {
    await p.menu("respaldo"); const m = await sube(p, R({ ajustes: AJ, m1: mov({ cuenta: "c9" }) }, { fecha: undefined, version: undefined, fotos: { f1: { full: "x" } } })); A.match(m, /sin fecha[\s\S]*1 movimiento es de cuentas que no están[\s\S]*1 foto está dañada/); A.equal(await p.locator("#bkGo").count(), 1);
  });
  caso("el respaldo que descarga CAJA siempre pasa su propia revisión", async (n, p) => {
    await p.cuenta("Yape", 100); await p.gasto(20, "mio"); await p.menu("respaldo"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#bkDown")]), x = require("fs").readFileSync(await d.path(), "utf8"); A.match(await sube(p, x), /con 1 movimientos/); A.equal(await p.locator("#bkGo").count(), 1);
  });
  await Promise.all(P);
});
