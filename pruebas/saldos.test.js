// node --test pruebas/saldos.test.js      Saldos tras editar: lo que muestra CAJA contra un cálculo aparte, en céntimos
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), C = require("./comun.js"), X = require("../lib/exceljs.min.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const T = 1798800000000, HORA = "2027-01-02T12:00:00-05:00", ANA = "ana@prueba.pe", FILA = "uid-" + ANA;
const cta = (id, nombre, inicial) => ({ id, nombre, inicial, moneda: "PEN" }), mov = (n, o) => ({ id: "m" + (T + n * 6e4), kind: "mov", ts: T + n * 6e4, tipo: "out", monto: 30, desc: "mov" + n, cat: "Comida", texto: "", cuenta: "y", ...o });
const DOS = [cta("y", "Yape", 130), cta("b", "BCP", 500)];
const pon = async (p, cuentas, movs) => { await p.evaluate((d) => localStorage.setItem("caja-v5", JSON.stringify(d)), { libros: [{ id: "principal", nombre: "Personal" }], data: { principal: { cuentas, movs, metas: [], limites: {}, fijos: [] } }, tc: null }); await p.reload(); await p.waitForTimeout(500); };
const guardado = async (p) => JSON.parse(await p.local()).data.principal;
// cálculo aparte: no usa nada de la app
const calc = ({ cuentas, movs }) => { const r = {}; for (const c of cuentas) r[c.id] = Math.round(c.inicial * 100); for (const m of movs) { const k = Math.round(m.monto * 100); if (m.tipo === "tr") { r[m.desde] -= k; r[m.hacia] += m.montoDest != null ? Math.round(m.montoDest * 100) : k; } else r[m.cuenta] += m.tipo === "in" ? k : -k; } return Object.fromEntries(cuentas.map((c) => [c.nombre, r[c.id] / 100])); };
const pantalla = (p) => p.evaluate(() => { document.querySelector('#tabbar [data-vista="inicio"]').click(); const r = {}; for (const x of document.querySelectorAll('#home [aria-label*="S/"]')) { const m = x.getAttribute("aria-label").match(/^(.+?): (te queda|saldo en contra) S\/ ([\d,.]*\d)/); if (m) r[m[1]] = (m[2] === "te queda" ? 1 : -1) * Number(m[3].replace(/,/g, "")); } return r; });
const edita = async (p, id, f) => { await p.evaluate((i) => { const x = document.createElement("button"); x.dataset.editmov = i; document.getElementById("chat").append(x); x.click(); x.remove(); }, id); await p.waitForTimeout(120); await f(); await p.click("#edSave"); await p.waitForTimeout(350); };
const cuadra = async (p, que) => { const d = await guardado(p), e = calc(d); A.deepEqual(await pantalla(p), e, que); return e; };
const excel = async (p, nombre, per = "de este mes") => {
  const fin = p.waitForEvent("download", { timeout: 20000 }), n = await p.locator("#chat .dl").count(); await p.evaluate(() => document.querySelector('#tabbar [data-vista="chat"]')?.click()); await p.evaluate((t) => { document.getElementById("entrada").value = t; document.getElementById("form").requestSubmit(); }, `excel de ${nombre} ${per}`);
  await p.waitForFunction((k) => document.querySelectorAll("#chat .dl").length > k, n, { timeout: 20000 }); await p.evaluate(() => [...document.querySelectorAll("#chat .dl")].at(-1).click());
  const w = new X.Workbook(); await w.xlsx.load(fs.readFileSync(await (await fin).path())); const r = { titulo: "", final: null, cuadra: "" };
  w.eachSheet((h) => h.eachRow((f) => { const v = f.values.map((x) => (x && x.result !== undefined ? x.result : x)); if (/Saldo final/.test(v[1])) r.final = v[2]; if (/[Cc]uadra/.test(String(v[1]))) r.cuadra = v[1]; if (/Movimientos ·/.test(String(v[1]))) r.titulo = v[1]; })); return r;
};

test("saldos", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, f)), nuevo = (n = C.nube(), url = u) => C.equipo(b, url, n, { hora: HORA });
  caso("gasto de S/30 de Yape a BCP: Yape 130 y BCP 470, sin recargar", async () => {
    const p = await nuevo(); await pon(p, DOS, []); A.deepEqual(await pantalla(p), { Yape: 130, BCP: 500 });
    await p.gasto(30, "Mercado"); A.deepEqual(await pantalla(p), { Yape: 100, BCP: 500 }); const [m] = (await guardado(p)).movs;
    await edita(p, m.id, () => p.selectOption("#edCuenta", "b")); A.deepEqual(await pantalla(p), { Yape: 130, BCP: 470 });
    const d = await guardado(p); A.equal(d.movs.length, 1); const { ed, cuenta, ...resto } = d.movs[0], { cuenta: c0, ...antes } = m; A.ok(ed); A.equal(cuenta, "b"); A.deepEqual(resto, antes, "solo cambió la cuenta"); A.deepEqual(d.cuentas.map((c) => c.inicial), [130, 500]);
    await p.reload(); await p.waitForTimeout(500); A.deepEqual(await pantalla(p), { Yape: 130, BCP: 470 }); A.deepEqual(p.errores, []);
  });
  caso("ingresos, montos, categorías, tipo y varios cambios seguidos", async () => {
    const p = await nuevo(); await pon(p, [...DOS, cta("z", "Plin", 50)], [mov(0), mov(1, { tipo: "in", monto: 80.5, cat: "Ingreso" }), mov(2, { tipo: "tr", monto: 12.3, cat: "Transferencia", cuenta: undefined, desde: "y", hacia: "b" })]); const id = (n) => "m" + (T + n * 6e4);
    await cuadra(p, "al abrir");
    for (const c of ["b", "z", "y", "b"]) { await edita(p, id(1), () => p.selectOption("#edCuenta", c)); await cuadra(p, "ingreso a " + c); await edita(p, id(0), () => p.selectOption("#edCuenta", c)); await cuadra(p, "gasto a " + c); }
    await edita(p, id(0), () => p.fill("#edMonto", "45.25")); await cuadra(p, "monto"); await edita(p, id(2), () => p.fill("#edMonto", "20")); await cuadra(p, "monto de transferencia");
    const e = await cuadra(p, "antes de categoría"); await edita(p, id(0), () => p.selectOption("#edCat", "Salud")); A.deepEqual(await cuadra(p, "categoría"), e, "la categoría no mueve saldos");
    await edita(p, id(0), () => p.click('#edTipo [data-v="in"]')); await cuadra(p, "gasto a ingreso"); await edita(p, id(0), async () => { await p.selectOption("#edCuenta", "z"); await p.fill("#edMonto", "9.99"); await p.click('#edTipo [data-v="out"]'); }); await cuadra(p, "todo a la vez");
    A.equal((await guardado(p)).movs.length, 3); A.deepEqual(p.errores, []);
  });
  caso("dos equipos abiertos: los dos muestran el saldo corregido", async () => {
    const n = C.nube(), { id, ...m } = mov(0); n.filas[FILA] = { version: 1, datos: { app: "CAJA", w: "x", docs: { ajustes: { cuentas: DOS, metas: [], limites: {}, fijos: [] }, [id]: m } } };
    const p = await nuevo(n), q = await nuevo(n); await p.entra(ANA); await q.entra(ANA); A.deepEqual(await pantalla(q), { Yape: 100, BCP: 500 });
    for (const [x, y, c, e] of [[p, q, "b", { Yape: 130, BCP: 470 }], [q, p, "y", { Yape: 100, BCP: 500 }]]) {
      await edita(x, id, () => x.selectOption("#edCuenta", c)); A.deepEqual(await pantalla(x), e); await x.waitForTimeout(2200);
      await y.menu("sincronizar"); await y.click("#sbNow"); await y.waitForTimeout(700); await y.click("#sheetX"); await y.waitForTimeout(300); A.deepEqual(await pantalla(y), e); await y.waitForTimeout(300);
    }
  });
  caso("el Excel de cada cuenta da el mismo saldo que la pantalla y que el cálculo aparte", async () => {
    const p = await nuevo(); await pon(p, DOS, [mov(0), mov(1, { tipo: "in", monto: 10, cat: "Ingreso", cuenta: "b" })]); await pantalla(p); await edita(p, "m" + T, () => p.selectOption("#edCuenta", "b")); const e = await cuadra(p, "pantalla"); A.deepEqual(e, { Yape: 130, BCP: 480 });
    for (const c of ["Yape", "BCP"]) { const r = await excel(p, c); A.ok(r.titulo.includes(c)); A.equal(r.final, e[c]); A.match(r.cuadra, /✓ Cuadra/); }
  });
  caso("«Cuadra» sigue afirmando cuando es correcto: mes pasado, todo el historial, dólares y transferencias", async () => {
    const D = 864e5, p = await nuevo(); await pon(p, [...DOS, { ...cta("u", "Ahorro", 20), moneda: "USD" }], [mov(0, { ts: T - 20 * D, id: "m1" }), mov(1, { ts: T - 3 * D, id: "m2", tipo: "in", monto: 10.1, cat: "Ingreso" }), mov(2, { tipo: "tr", monto: 37.5, montoDest: 10, cat: "Transferencia", cuenta: undefined, desde: "y", hacia: "u" })]); await pantalla(p);
    for (const [c, per, fin] of [["Yape", "de diciembre", 110.1], ["Yape", "de todo", 72.6], ["Yape", "de este mes", 72.6], ["Ahorro", "de este mes", 30]]) { const r = await excel(p, c, per); A.ok(r.titulo.includes(c), r.titulo); A.equal(r.final, fin, c + " " + per + " · " + r.titulo); A.match(r.cuadra, /✓ Cuadra/); }
  });
  caso("«Cuadra» avisa si el reporte y el saldo de la cuenta no coinciden", async () => {
    // se sirve CAJA con el defecto de antes (el saldo no se vuelve a calcular) para comprobar que el aviso ya no es siempre afirmativo
    let roto = 0; const v = await C.servir({ "/index.html": (x) => x.replace("if (ledger && ledgerVigente(ledger.vals)) return ledger;", () => { roto++; return "if (ledger && ledger.vals.length === ledgerVals().length) return ledger;"; }) });
    try { const p = await nuevo(C.nube(), v.u); A.equal(roto > 0, true); await pon(p, DOS, [mov(0), mov(1, { cuenta: "b", monto: 5 })]); await pantalla(p); await edita(p, "m" + T, () => p.selectOption("#edCuenta", "b")); A.deepEqual(await pantalla(p), { Yape: 100, BCP: 495 }); A.match((await excel(p, "bcp")).cuadra, /no cuadra/); } finally { v.s.close(); }
  });
  for (const semilla of [7, 42]) caso("operaciones al azar, semilla " + semilla, async () => {
    let x = semilla; const R = (n) => { x = (x + 0x6D2B79F5) | 0; let k = Math.imul(x ^ (x >>> 15), 1 | x); k = (k + Math.imul(k ^ (k >>> 7), 61 | k)) ^ k; return ((k ^ (k >>> 14)) >>> 0) % n; };
    const p = await nuevo(), cs = [cta("y", "Yape", 130.1), cta("b", "BCP", 500.2), cta("z", "Plin", 50.3)], sig = { y: "b", b: "z", z: "y" };
    await pon(p, cs, Array.from({ length: 12 }, (_, i) => { const k = ["out", "in", "tr"][R(3)], a = "ybz"[R(3)]; return mov(i, { tipo: k, monto: (R(9000) + 1) / 100, cat: k === "tr" ? "Transferencia" : k === "in" ? "Ingreso" : "Comida", ...(k === "tr" ? { cuenta: undefined, desde: a, hacia: sig[a] } : { cuenta: a }) }); })); await cuadra(p, "inicio");
    for (let i = 0; i < 30; i++) { const ms = (await guardado(p)).movs, m = ms[R(ms.length)], q = m.tipo === "tr" ? 1 : R(4);
      if (q === 1) await edita(p, m.id, () => p.fill("#edMonto", ((R(9000) + 1) / 100).toFixed(2))); else if (q === 3) await edita(p, m.id, () => p.click(`#edTipo [data-v="${m.tipo === "in" ? "out" : "in"}"]`)); else await edita(p, m.id, () => p.selectOption("#edCuenta", sig[m.cuenta]));
      await cuadra(p, `paso ${i}, operación ${q}`); }
    A.equal((await guardado(p)).movs.length, 12); A.deepEqual(p.errores, []);
  });
  await Promise.all(P);
});
