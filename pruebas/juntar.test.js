// node --test pruebas/juntar.test.js      «Son míos» y «Recuperar»: avisan, preguntan lo dudoso, no duplican y se pueden deshacer
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const ANA = "ana@prueba.pe", U = "uid-" + ANA, T = 1798800000000, mov = (monto, desc, o = {}) => ({ kind: "mov", ts: T, tipo: "out", monto, desc, cat: "Comida", texto: "", cuenta: "cA", ...o }), aj = (id, nombre) => ({ cuentas: [{ id, nombre, inicial: 100, moneda: "PEN" }], metas: [], limites: {}, fijos: [] });
const pone = (n, m) => { n.filas[U] = { version: 1, datos: { app: "CAJA", w: "x", docs: { ajustes: aj("cA", "Yape"), ...structuredClone(m) } } }; }, docs = (n) => n.filas[U].datos.docs, l = (n) => Object.entries(docs(n)).filter(([k]) => /^m\d/.test(k)).map(([, m]) => `${m.desc} ${m.monto}`).sort();
const espera = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; }, llaves = (p, re) => p.evaluate((x) => Object.keys(localStorage).filter((k) => new RegExp(x).test(k)), re);
const siembra = async (p, m, cta = "cA", nombre = "Yape") => { await p.evaluate(([x, a]) => localStorage.setItem("caja-v5", JSON.stringify({ libros: [{ id: "principal", nombre: "Personal" }], data: { principal: { ...a, movs: Object.entries(x).map(([id, v]) => ({ id, ...v })) } } })), [m, aj(cta, nombre)]); await p.reload(); await p.waitForTimeout(500); };
const pide = (p) => espera(() => p.evaluate(() => document.getElementById("sheetTitle").textContent === "Revisa estos cambios" && !document.getElementById("sheet").hidden && !!document.querySelector("[data-el]")));
const deshace = async (p) => { if (!(await p.evaluate(() => document.getElementById("sheet").hidden))) await p.click("#sheetX"); await p.waitForTimeout(400); await p.menu("sincronizar"); await p.click("#juntaNo"); A.ok(await espera(async () => !(await llaves(p, "^caja-juntado-")).length), "se deshizo"); await p.waitForTimeout(500); };

test("juntar y deshacer", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, async () => { const w = C.nube(), p = await C.equipo(b, u, w); try { await f(w, p); A.deepEqual(p.errores, []); } finally { await p.context().close(); } }));
  caso("antes de juntar avisa a qué cuenta van, qué pasa y que se puede deshacer", async (n, p) => {
    pone(n, {}); await siembra(p, { [`m${T}-aa`]: mov(5, "suelto") }, "cB", "Plin"); p.mio = false; await p.entra(ANA); A.match(p.pregunto, /Plin[\s\S]*Antes de juntarlos[\s\S]*ana@prueba\.pe[\s\S]*todos sus equipos[\s\S]*repetido o ya eliminado[\s\S]*deshacerlo/); A.deepEqual(l(n), []);
    p.acepta = false; await p.menu("sincronizar"); await p.click("[data-sinc]"); A.match(p.dialogos.at(-1), /Hazlo solo si son tuyos[\s\S]*Podrás deshacerlo/); await p.waitForTimeout(700); A.deepEqual(l(n), [], "si cancela no junta"); A.equal((await llaves(p, "^caja-v5-de-sin-")).length, 1);
  });
  caso("una copia vieja de la misma cuenta no revive lo eliminado: pregunta; «no agregar» lo deja fuera", async (n, p) => {
    const M = { [`m${T}`]: mov(7, "queda") }; pone(n, M); await siembra(p, { ...M, [`m${T + 1e6}`]: mov(20, "eliminado", { ts: T + 1e6 }), [`m${T + 2e6}`]: mov(9, "eliminado-dos", { ts: T + 2e6 }) }); await p.entra(ANA); A.ok(await pide(p)); A.doesNotMatch(await p.innerText("#toast"), /Junté \d/, "lo dudoso no se cuenta como juntado"); A.match(await p.innerText("#sheetBody"), /no está\. Puede ser nuevo, o uno que ya eliminaste/); A.deepEqual(l(n), ["queda 7"]);
    await p.click('[data-todos="cuenta"]'); A.ok(await espera(async () => !(await llaves(p, "^caja-v5-de-uid")).length)); await p.reload(); await p.waitForTimeout(1200); A.deepEqual(l(n), ["queda 7"]);
  });
  caso("esa misma copia con algo que sí era nuevo: se agrega el que se elige", async (n, p) => {
    const M = { [`m${T}`]: mov(7, "queda") }; pone(n, M); await siembra(p, { ...M, [`m${T + 1e6}`]: mov(20, "nuevo", { ts: T + 1e6 }), [`m${T + 2e6}`]: mov(9, "eliminado", { ts: T + 2e6 }) }); await p.entra(ANA); A.ok(await pide(p));
    await p.locator("[data-duda]", { hasText: "nuevo, −" }).locator('[data-el="equipo"]').click(); A.ok(await espera(() => l(n).length === 2)); A.deepEqual(l(n), ["nuevo 20", "queda 7"]); await p.waitForTimeout(700); await p.locator("[data-duda]").locator('[data-el="cuenta"]').click(); A.ok(await espera(async () => !(await llaves(p, "^caja-v5-de-uid")).length)); A.deepEqual(l(n), ["nuevo 20", "queda 7"]);
  });
  caso("un respaldo antiguo restaurado sin sesión tampoco revive lo eliminado, aunque su identificador sea nuevo", async (n, p) => {
    const M = { [`m${T}-aa`]: mov(7, "queda") }; pone(n, M); await p.menu("respaldo"); await p.setInputFiles("#bkFile", { name: "r.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "CAJA", version: 1, fecha: "2027-01-01T00:00:00Z", docs: { ajustes: aj("cA", "Yape"), ...M, [`m${T + 1e6}-bb`]: mov(20, "eliminado", { ts: T + 1e6 }) } })) }); await p.click("#bkGo"); await p.waitForTimeout(900);
    await p.entra(ANA); A.ok(await pide(p)); A.deepEqual(l(n), ["queda 7"]); await p.click('[data-el="cuenta"]'); A.ok(await espera(async () => !(await llaves(p, "^caja-v5-de-uid")).length)); A.deepEqual(l(n), ["queda 7"]);
  });
  for (const [el, queda] of [["cuenta", ["menú 18"]], ["ambos", ["menú 18", "menú 18"]]]) caso(`el mismo gasto anotado con otro identificador y otra cuenta «Yape»: pregunta; elegir «${el}»`, async (n, p) => {
    pone(n, { [`m${T}-aa`]: mov(18, "menú") }); await siembra(p, { [`m${T + 9e4}-bb`]: mov(18, "Menú".toLowerCase(), { ts: T + 9e4, cuenta: "cZ" }) }, "cZ"); await p.entra(ANA); A.ok(await pide(p)); A.match(await p.innerText("#sheetBody"), /Parece el mismo movimiento/); A.deepEqual(l(n), ["menú 18"]); await p.click(`[data-el="${el}"]`); A.ok(await espera(async () => !(await llaves(p, "^caja-v5-de-uid")).length)); A.deepEqual(l(n), queda);
  });
  caso("deshacer «Son míos»: la cuenta queda igual que antes y los originales vuelven aparte, completos", async (n, p) => {
    pone(n, { [`m${T}-aa`]: mov(7, "de-ana") }); const antes = structuredClone(docs(n)); await siembra(p, { [`m${T + 1e6}-bb`]: mov(5, "suelto", { ts: T + 1e6, cuenta: "cB" }) }, "cB", "Plin"); await p.entra(ANA); A.deepEqual(l(n), ["de-ana 7", "suelto 5"]); A.equal(docs(n).ajustes.cuentas.length, 2); A.equal((await llaves(p, "^caja-juntado-")).length, 1, "los originales se conservan");
    await deshace(p); A.deepEqual(docs(n), antes); const k = (await llaves(p, "^caja-v5-de-sin-"))[0]; A.match(await p.evaluate((x) => localStorage.getItem(x), k), /suelto/); await p.reload(); await p.waitForTimeout(1200); A.deepEqual(docs(n), antes); A.doesNotMatch(await p.innerText("#home"), /suelto|Plin/i);
    await p.menu("sincronizar"); await p.click("[data-sinc]"); A.ok(await espera(() => l(n).length === 2), "se puede volver a juntar"); A.deepEqual(l(n), ["de-ana 7", "suelto 5"]);
  });
  caso("deshacer no toca lo que se cambió ni lo que se agregó después", async (n, p) => {
    pone(n, { [`m${T}-aa`]: mov(7, "de-ana") }); await siembra(p, { [`m${T + 1e6}-bb`]: mov(5, "uno", { ts: T + 1e6, cuenta: "cB" }), [`m${T + 2e6}-cc`]: mov(6, "dos", { ts: T + 2e6, cuenta: "cB" }) }, "cB", "Plin"); await p.entra(ANA); A.equal(l(n).length, 3);
    Object.assign(docs(n)[`m${T + 1e6}-bb`], { monto: 50, ed: Date.now() }); docs(n)[`m${T + 3e6}-dd`] = mov(1, "posterior", { ts: T + 3e6 }); n.filas[U].version++; n.filas[U].datos.w = "otro"; await p.reload(); await p.waitForTimeout(900); await deshace(p); A.deepEqual(l(n), ["de-ana 7", "posterior 1", "uno 50"]); A.deepEqual(docs(n).ajustes.cuentas.map((c) => c.id).sort(), ["cA", "cB"], "la cuenta con movimientos se queda");
  });
  caso("si falla la red al deshacer no cambia nada, y al confirmar se quita la copia", async (n, p) => {
    pone(n, {}); await siembra(p, { [`m${T}-bb`]: mov(5, "suelto") }); await p.entra(ANA); const d = structuredClone(docs(n)), r = n.ruta; let corta = true; await p.context().route((x) => x.hostname.endsWith("supabase.co"), (x) => (corta ? x.abort() : r(x)));
    await p.menu("sincronizar"); await p.click("#juntaNo"); A.ok(await espera(async () => /No cambié nada/.test(await p.innerText("#codeMsg")))); A.deepEqual(docs(n), d); A.equal((await llaves(p, "^caja-v5-de-sin-")).length, 0); A.equal((await llaves(p, "^caja-juntado-")).length, 1); corta = false;
    await p.click("#juntaSi"); await p.waitForTimeout(400); A.equal((await llaves(p, "^caja-juntado-")).length, 0); A.deepEqual(docs(n), d);
  });
  caso("sin sesión: volver a mostrar lo guardado aparte y deshacerlo", async (n, p) => {
    await siembra(p, { [`m${T}-aa`]: mov(7, "visible") }); await p.evaluate(([m, a]) => localStorage.setItem("caja-v5-de-sin-x1", JSON.stringify({ cuando: 1, docs: { ajustes: a, ["m" + m.ts + "-bb"]: m } })), [mov(5, "aparte", { ts: T + 1e6, cuenta: "cB" }), aj("cB", "Plin")]); const antes = await p.evaluate(() => JSON.parse(localStorage.getItem("caja-v5")).data.principal);
    await p.menu("sincronizar"); await p.click("[data-sinc]"); await p.waitForTimeout(700); A.match(await p.local(), /aparte/); A.equal((await llaves(p, "^caja-v5-de-sin-")).length, 0); await deshace(p); const d = await p.evaluate(() => JSON.parse(localStorage.getItem("caja-v5")).data.principal); A.deepEqual(d.movs, antes.movs); A.deepEqual(d.cuentas, antes.cuentas); A.equal((await llaves(p, "^caja-v5-de-sin-")).length, 1);
  });
  caso("sin espacio para la copia de los originales no junta nada", async (n, p) => {
    pone(n, { [`m${T}-aa`]: mov(7, "de-ana") }); await siembra(p, { [`m${T + 1e6}-bb`]: mov(5, "suelto") }); p.mio = false; await p.entra(ANA); const d = structuredClone(docs(n)), k = (await llaves(p, "^caja-v5-de-sin-"))[0], c = await p.evaluate((x) => localStorage.getItem(x), k);
    await p.evaluate(() => { let x = "x".repeat(1e6); for (let i = 0; x.length; ) { try { localStorage.setItem("relleno" + i, x); i++; } catch (e) { x = x.slice(0, Math.floor(x.length / 2)); } } }); await p.menu("sincronizar"); await p.click("[data-sinc]"); await p.waitForTimeout(1200); A.deepEqual(docs(n), d); A.equal(await p.evaluate((x) => localStorage.getItem(x), k), c);
  });
  await Promise.all(P);
});
