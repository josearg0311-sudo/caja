// node --test pruebas/identificadores.test.js      Ningún movimiento se pierde ni se duplica, aunque dos equipos anoten a la misma hora
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), path = require("path"), C = require("./comun.js");
const ExcelJS = require(path.join(__dirname, "..", "lib", "exceljs.min.js"));
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const ANA = "ana@prueba.pe", FILA = "uid-" + ANA, MISMA = new Date("2027-01-02T15:00:00Z");
const VIEJOS = { m1798800000000: { kind: "mov", ts: 1798800000000, tipo: "out", monto: 7, desc: "Antiguo uno", cat: "Comida", texto: "", cuenta: "c1" }, m1798800060000: { kind: "mov", ts: 1798800060000, tipo: "in", monto: 50.5, desc: "Antiguo dos", cat: "Ingreso", texto: "", cuenta: "c1" } };
const nube = () => { const n = C.nube(), r = n.ruta; n.cortados = new Set(); n.filas[FILA] = { version: 1, datos: { app: "CAJA", w: "x", docs: { ajustes: { cuentas: [{ id: "c1", nombre: "Yape", inicial: 100, moneda: "PEN" }], metas: [], limites: {}, fijos: [] }, ...structuredClone(VIEJOS) } } };
  n.ruta = async (x) => { const q = x.request(), dato = q.url().includes("supabase.co"); if (dato && n.cortados.has(q.frame().page())) return x.abort(); if (n.pierdeRespuesta && dato && q.method() === "PATCH") { n.pierdeRespuesta--; await r({ request: () => q, fulfill: () => x.abort() }); return; } return r(x); }; return n; };
const docs = (n) => n.filas[FILA].datos.docs, movs = (n) => Object.entries(docs(n)).filter(([k]) => /^m\d/.test(k)).map(([id, m]) => ({ id, ...m })), descs = (n) => movs(n).map((m) => m.desc).sort();
const nuevos = (n) => movs(n).filter((m) => !(m.id in VIEJOS)), espera = async (f) => { for (let i = 0; i < 80; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
// equipos con la misma cuenta y, si se pide, con el reloj detenido en el mismo milisegundo
async function equipos(n, k, parado) { const L = []; for (let i = 0; i < k; i++) { const p = await C.equipo(b, u, n); await p.entra(ANA); if (parado) await p.clock.setFixedTime(MISMA); p.ve = () => p.evaluate(() => JSON.parse(localStorage.getItem("caja-sync-cache")).docs); L.push(p); } return L; }
const alDia = async (p, n) => { await p.reload(); A.ok(await espera(async () => JSON.stringify(Object.keys(await p.ve()).sort()) === JSON.stringify(Object.keys(docs(n)).sort())), "el equipo queda igual que la nube"); };
const abre = async (p, atr, id) => p.evaluate(([a, i]) => { const x = document.createElement("button"); x.setAttribute(a, i); document.getElementById("chat").append(x); x.click(); x.remove(); }, [atr, id]);
const edita = async (p, id, monto) => { await abre(p, "data-editmov", id); await p.fill("#edMonto", String(monto)); await p.click("#edSave"); await p.waitForTimeout(300); };
const voucher = async (p, o) => { const g = await b.newPage({ viewport: { width: 720, height: 900 } }); await g.setContent(`<body style="font:36px Arial;margin:60px;background:#fff"><h1>¡Yapeaste!</h1><p style="font-size:96px;margin:30px 0"><b>S/ ${o.monto}</b></p><p>${o.desc}</p><p>15 nov. 2026 - 04:20 p. m.</p><p>Nro. de operación ${o.op}</p>`); const img = await g.screenshot(); await g.close();
  await p.setInputFiles("#vFile", { name: "v.png", mimeType: "image/png", buffer: img }); await p.waitForFunction((m) => [...document.querySelectorAll("#sheetBody input")].some((i) => +i.value === +m), o.monto, { timeout: 40000 }); await p.evaluate(() => { document.getElementById("vMore").open = true; }); await p.fill("#vOp", o.op); await p.fill("#vDesc", o.desc); await p.fill("#vFecha", "2026-11-15T16:20"); };
const intactos = (n) => { for (const [id, m] of Object.entries(VIEJOS)) A.deepEqual(docs(n)[id], m, id + " no cambia"); };

test("identificadores", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, f));
  caso("dos equipos anotan en el mismo milisegundo: quedan los dos, con su hora exacta", async () => {
    const n = nube(), [p, q] = await equipos(n, 2, true); await Promise.all([p.gasto(1, "uno"), q.gasto(2, "dos")]);
    A.ok(await espera(() => nuevos(n).length === 2)); A.deepEqual(nuevos(n).map((m) => [m.desc.toLowerCase(), m.monto, m.ts]).sort(), [["dos", 2, +MISMA], ["uno", 1, +MISMA]]); intactos(n);
    for (const x of [p, q]) { await alDia(x, n); A.match(await x.innerText("#home"), /Entró\s+S\/ 50\.50\s+Salió\s+S\/ 10\.00/, "7 + 1 + 2 en gastos, una vez cada uno"); A.deepEqual(x.errores, []); }
  });
  caso("tres equipos sin conexión, cuatro movimientos cada uno a la misma hora: suben los doce, una vez cada uno", async () => {
    const n = nube(), L = await equipos(n, 3, true); L.forEach((p) => n.cortados.add(p));
    await Promise.all(L.map(async (p, i) => { for (let k = 1; k <= 4; k++) await p.gasto(k, `eq${i}-${k}`); })); A.equal(nuevos(n).length, 0); n.cortados.clear(); await Promise.all(L.map((p) => p.reload()));
    A.ok(await espera(() => nuevos(n).length >= 12)); await L[0].waitForTimeout(2500); A.deepEqual(nuevos(n).map((m) => m.desc.toLowerCase()).sort(), L.flatMap((_, i) => [1, 2, 3, 4].map((k) => `eq${i}-${k}`)).sort()); intactos(n); for (const p of L) await alDia(p, n);
  });
  caso("dos vouchers distintos del mismo minuto, en dos equipos: quedan los dos", async () => {
    const n = nube(), [p, q] = await equipos(n, 2); await Promise.all([voucher(p, { monto: "37.50", desc: "Persona Uno", op: "01234501" }), voucher(q, { monto: "12.00", desc: "Persona Dos", op: "01234502" })]); await Promise.all([p.click("#vSave"), q.click("#vSave")]);
    A.ok(await espera(() => nuevos(n).length === 2)); const [x, y] = nuevos(n); A.equal(x.ts, y.ts, "misma fecha y hora"); A.deepEqual([x.monto, y.monto].sort(), [12, 37.5]); intactos(n); await alDia(p, n); await alDia(q, n);
  });
  caso("el mismo voucher leído en dos equipos a la vez sigue siendo un solo movimiento", async () => {
    const n = nube(), [p, q] = await equipos(n, 2), v = { monto: "37.50", desc: "Persona Uno", op: "01234501" }; await Promise.all([voucher(p, v), voucher(q, v)]); await Promise.all([p.click("#vSave"), q.click("#vSave")]);
    A.ok(await espera(() => nuevos(n).length >= 1)); await p.waitForTimeout(3500); A.equal(nuevos(n).length, 1); intactos(n);
  });
  caso("si la respuesta de la nube se pierde, el reintento no duplica", async () => {
    const n = nube(), [p] = await equipos(n, 1); n.pierdeRespuesta = 1; await p.gasto(3, "reintento"); A.ok(await espera(() => nuevos(n).length === 1)); await p.reload(); await p.waitForTimeout(4000); A.equal(nuevos(n).length, 1); A.equal((await p.evaluate(() => JSON.parse(localStorage.getItem("caja-sync-cache")).pending)).length, 0, "no queda nada pendiente"); intactos(n);
  });
  caso("editar un movimiento antiguo conserva su identificador, y editarlo en dos equipos no lo duplica", async () => {
    const n = nube(), [p, q] = await equipos(n, 2); await Promise.all([edita(p, "m1798800000000", 8), edita(q, "m1798800000000", 9)]); await p.waitForTimeout(4500);
    A.deepEqual(movs(n).map((m) => m.id).sort(), Object.keys(VIEJOS)); const m = docs(n).m1798800000000; A.ok([8, 9].includes(m.monto)); A.deepEqual({ ...m, monto: 7, ed: undefined, op: undefined }, { ...VIEJOS.m1798800000000, ed: undefined, op: undefined }); A.deepEqual(docs(n).m1798800060000, VIEJOS.m1798800060000); await alDia(p, n); await alDia(q, n);
  });
  caso("eliminar uno de dos movimientos gemelos deja el otro, y deshacer lo devuelve igual", async () => {
    const n = nube(), [p, q] = await equipos(n, 2, true); await Promise.all([p.gasto(4, "gemelo"), q.gasto(4, "gemelo")]); A.ok(await espera(() => nuevos(n).length === 2)); const [x, y] = nuevos(n); await alDia(p, n);
    const borra = async (id) => { await p.click('#tabbar [data-vista="movs"]'); await p.click(`[data-mvd="${id}"]:visible`); await p.click("#mdDel"); await p.click("#mdDel"); await p.waitForTimeout(200); };
    await borra(x.id); await p.click("#toastU"); await p.waitForTimeout(3000); A.deepEqual(docs(n)[x.id], (({ id, ...m }) => m)(x)); A.equal(nuevos(n).length, 2);
    await borra("m1798800000000"); await p.click("#toastU"); await p.waitForTimeout(3000); intactos(n); await borra(x.id); A.ok(await espera(() => !docs(n)[x.id])); A.ok(docs(n)[y.id]); await alDia(q, n);
  });
  caso("editar sin conexión, salir y volver a entrar: queda la edición, una sola vez", async () => {
    const n = nube(), [p] = await equipos(n, 1); n.cortados.add(p); await edita(p, "m1798800000000", 9); await p.sale(); n.cortados.clear(); await p.entra(ANA); A.ok(await espera(() => docs(n).m1798800000000.monto === 9)); A.equal(movs(n).length, 2);
  });
  caso("respaldo y restauración: mismos identificadores, y restaurar dos veces no duplica", async () => {
    const n = nube(), [p, q] = await equipos(n, 2, true); await Promise.all([p.gasto(1, "uno"), q.gasto(2, "dos")]); A.ok(await espera(() => nuevos(n).length === 2)); await alDia(p, n); const antes = structuredClone(docs(n));
    await p.menu("respaldo"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#bkDown")]), f = await d.path(), j = JSON.parse(fs.readFileSync(f, "utf8")); A.deepEqual(Object.keys(j.docs).filter((k) => /^m\d/.test(k)).sort(), Object.keys(antes).filter((k) => /^m\d/.test(k)).sort());
    for (let i = 0; i < 2; i++) { await p.reload(); await p.waitForTimeout(500); await p.menu("respaldo"); await p.setInputFiles("#bkFile", { name: "r.json", mimeType: "application/json", buffer: fs.readFileSync(f) }); await p.click("#bkGo"); await p.waitForTimeout(2500); }
    for (const [k, m] of Object.entries(antes)) if (/^m\d/.test(k)) A.deepEqual(docs(n)[k], m); A.equal(movs(n).length, 4);
  });
  caso("lista pegada en dos equipos a la misma hora, y las dos salen en el Excel", async () => {
    const n = nube(), [p, q] = await equipos(n, 2, true); const pega = async (x, t) => { await x.menu("varias"); await x.fill("#bkTx", t); await x.waitForTimeout(500); await x.click("#bkGo2"); await x.waitForTimeout(400); };
    await Promise.all([pega(p, "taxi 12\nmenú 15"), pega(q, "pasaje 3\ncafé 6")]); A.ok(await espera(() => nuevos(n).length === 4)); await alDia(p, n); A.equal(nuevos(n).reduce((a, m) => a + m.monto, 0), 36);
    await p.menu("reportes"); await p.locator("#chat .opt", { hasText: "Excel" }).last().click(); await p.locator("#chat .opt", { hasText: "Este mes" }).last().click(); const [d] = await Promise.all([p.waitForEvent("download", { timeout: 20000 }), p.locator("#chat .dl", { hasText: ".xlsx" }).last().click({ timeout: 20000 })]);
    const w = new ExcelJS.Workbook(); await w.xlsx.load(fs.readFileSync(await d.path())); const txt = []; w.eachSheet((h) => h.eachRow((f) => txt.push(JSON.stringify(f.values)))); for (const k of ["Taxi", "Menú", "Pasaje", "Café"]) A.ok(txt.some((x) => x.includes(k)), k + " está en el Excel");
  });
  caso("sin cuenta: tres movimientos en el mismo milisegundo quedan en orden y se conservan al recargar", async () => {
    const p = await C.equipo(b, u, C.nube()); await p.cuenta("Yape", 100); await p.clock.setFixedTime(MISMA); for (const k of [1, 2, 3]) await p.gasto(k, "n" + k); await p.reload(); await p.waitForTimeout(500);
    const m = JSON.parse(await p.local()).data.principal.movs; A.deepEqual(m.map((x) => x.monto), [1, 2, 3]); A.equal(new Set(m.map((x) => x.id)).size, 3); A.match(await p.innerText("#home"), /94/);
  });
  await Promise.all(P);
});
