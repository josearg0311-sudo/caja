// node --test pruebas/conflictos.test.js      Dos equipos de la misma persona cambian lo mismo, con la sesión abierta
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const ANA = "ana@prueba.pe", F = "uid-" + ANA, T = 1798800000000, M = "m" + T, K = "caja-v5-de-uid-" + ANA;
const mov = (monto, desc, o = {}) => ({ kind: "mov", ts: T, tipo: "out", monto, desc, cat: "Comida", texto: "", cuenta: "a", ...o }), espera = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
async function dos() {
  const n = C.nube(), r = n.ruta, sin = new Set(); n.ruta = (x) => { let p = null; try { p = x.request().frame().page(); } catch (e) {} return sin.has(p) && new URL(x.request().url()).hostname.endsWith("supabase.co") ? x.abort() : r(x); };
  n.filas[F] = { version: 1, datos: { app: "CAJA", w: "x", docs: { ajustes: { cuentas: [{ id: "a", nombre: "Yape", inicial: 130, moneda: "PEN" }, { id: "b", nombre: "BCP", inicial: 500, moneda: "PEN" }], metas: [], limites: {}, fijos: [] }, [M]: mov(30, "Mercado"), ["m" + (T + 6e4)]: mov(5, "Pan", { ts: T + 6e4 }) } } };
  const L = []; for (let i = 0; i < 2; i++) { const p = await C.equipo(b, u, n); await p.entra(ANA); L.push(p);
    p.corta = () => sin.add(p); p.vuelve = async () => { sin.delete(p); await p.evaluate(() => dispatchEvent(new Event("online"))); };
    p.edita = async (f, id = M) => { await p.evaluate((i) => { const x = document.createElement("button"); x.dataset.editmov = i; document.getElementById("chat").append(x); x.click(); x.remove(); }, id); await p.waitForTimeout(150); await f(p); await p.click("#edSave"); await p.waitForTimeout(400); await p.evaluate(() => document.activeElement && document.activeElement.blur()); };
    p.elimina = async (id = M) => { await p.evaluate((i) => { document.querySelector('#tabbar [data-vista="movs"]').click(); document.querySelector(`[data-mvd="${i}"]`).click(); }, id); await p.click("#mdDel"); await p.click("#mdDel"); await p.waitForTimeout(400); };
    p.pide = () => espera(() => p.evaluate(() => document.getElementById("sheetTitle").textContent === "Revisa estos cambios" && !document.getElementById("sheet").hidden && !!document.querySelector("[data-el]"))); p.hoja = () => p.innerText("#sheetBody"); p.elige = async (x) => { await p.click(`[data-el=${x}]`); A.ok(await espera(() => p.evaluate((k) => !localStorage.getItem(k), K)), "queda resuelto"); await p.waitForTimeout(300); };
    p.saldo = () => p.evaluate(() => { document.querySelector('#tabbar [data-vista="inicio"]').click(); return [...new Set([...document.querySelectorAll('#home [aria-label*="te queda"]')].map((x) => x.getAttribute("aria-label").match(/^(\w+): te queda S\/ ([\d.]+)/).slice(1).join(" ")))].join(", "); }); }
  const docs = () => n.filas[F].datos.docs, ver = () => n.filas[F].version, l = () => Object.entries(docs()).filter(([k]) => /^m/.test(k)).map(([, m]) => `${m.desc} ${m.monto}`).sort();
  return { n, p: L[0], q: L[1], docs, l, ver, fin: async () => { for (const x of L) await x.context().close(); } };
}
const subio = (w, v) => espera(() => w.ver() > v);
test("conflictos entre equipos", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, async () => { const w = await dos(); try { await f(w); A.deepEqual([...w.p.errores, ...w.q.errores], []); } finally { await w.fin(); } }));
  for (const [sel, queda] of [["cuenta", ["Pan 5"]], ["equipo", ["Mercado 35", "Pan 5"]]]) caso(`uno elimina y el otro editó sin conexión: no reaparece solo; elegir «${sel}»`, async (w) => {
    const { p, q, l, ver } = w; q.corta(); await q.edita(() => q.fill("#edMonto", "35")); await p.elimina(); A.ok(await subio(w, 1)); A.deepEqual(l(), ["Pan 5"]); await q.vuelve(); A.ok(await q.pide());
    A.match(await q.hoja(), /En este equipo: Mercado, −S\/ 35[\s\S]*En tu cuenta: ya no está/); A.deepEqual(l(), ["Pan 5"], "lo eliminado no reaparece sin preguntar"); A.match(await q.evaluate(() => document.getElementById("sync").textContent), /Revisar cambios/); A.ok(await q.locator("#sync").isVisible(), "se ve en el celular"); A.equal(ver(), 2);
    await q.elige(sel); A.deepEqual(l(), queda); await p.reload(); await p.waitForTimeout(900); await q.reload(); await q.waitForTimeout(900); A.deepEqual(l(), queda); A.equal(await q.evaluate(() => document.getElementById("sync").textContent), "Sincronizado");
  });
  for (const [sel, queda] of [["cuenta", ["Mercado 35", "Pan 5"]], ["equipo", ["Pan 5"]]]) caso(`uno edita y el otro eliminó sin conexión: la edición no se pierde sola; elegir «${sel}»`, async (w) => {
    const { p, q, l } = w; q.corta(); await q.elimina(); await p.edita(() => p.fill("#edMonto", "35")); A.ok(await subio(w, 1)); await q.vuelve(); A.ok(await q.pide()); A.match(await q.hoja(), /En este equipo: lo eliminaste[\s\S]*En tu cuenta: Mercado, −S\/ 35/); A.deepEqual(l(), ["Mercado 35", "Pan 5"]); await q.elige(sel); A.deepEqual(l(), queda);
  });
  for (const [sel, x, sal] of [["cuenta", 35, "Yape 90.00, BCP 500.00"], ["equipo", 36, "Yape 89.00, BCP 500.00"]]) caso(`los dos cambian el monto: pregunta y queda uno, con el saldo que corresponde; elegir «${sel}»`, async (w) => {
    const { p, q, l, docs } = w; q.corta(); await q.edita(() => q.fill("#edMonto", "36")); await p.edita(() => p.fill("#edMonto", "35")); A.ok(await subio(w, 1)); await q.vuelve(); A.ok(await q.pide()); A.deepEqual(l(), ["Mercado 35", "Pan 5"]); await q.elige(sel); A.deepEqual(l(), [`Mercado ${x}`, "Pan 5"]); A.equal(docs()[M].monto, x); A.equal(await q.saldo(), sal); await p.reload(); await p.waitForTimeout(900); A.equal(await p.saldo(), sal);
  });
  caso("monto en uno y categoría en el otro: quedan los dos cambios, sin preguntar", async (w) => {
    const { p, q, docs } = w; q.corta(); await q.edita(() => q.selectOption("#edCat", "Salud")); await p.edita(() => p.fill("#edMonto", "35")); A.ok(await subio(w, 1)); await q.vuelve(); A.ok(await subio(w, 2)); A.deepEqual([docs()[M].monto, docs()[M].cat], [35, "Salud"]); A.equal(await q.evaluate((k) => localStorage.getItem(k), K), null);
  });
  caso("monto en uno y cuenta en el otro: es dinero en los dos lados, así que pregunta", async (w) => {
    const { p, q, docs } = w; q.corta(); await q.edita(() => q.selectOption("#edCuenta", "b")); await p.edita(() => p.fill("#edMonto", "35")); A.ok(await subio(w, 1)); await q.vuelve(); A.ok(await q.pide()); A.match(await q.hoja(), /30\.00 en BCP[\s\S]*35\.00 en Yape/); A.deepEqual([docs()[M].monto, docs()[M].cuenta], [35, "a"]);
  });
  caso("los dos hacen el mismo cambio, o los dos eliminan: no pregunta", async (w) => {
    const { p, q, l } = w; q.corta(); await q.edita(() => q.fill("#edMonto", "35")); await q.elimina("m" + (T + 6e4)); await p.edita(() => p.fill("#edMonto", "35")); await p.elimina("m" + (T + 6e4)); A.ok(await espera(() => l().length === 1)); await q.vuelve(); A.ok(await espera(() => q.evaluate(() => JSON.parse(localStorage.getItem("caja-sync-cache")).pending.length === 0))); await q.waitForTimeout(500); A.deepEqual(l(), ["Mercado 35"]); A.equal(await q.evaluate((k) => localStorage.getItem(k), K), null);
  });
  caso("lo que no choca sube aunque otra cosa choque, y nada de lo pendiente se pierde al salir", async (w) => {
    const { p, q, l } = w; q.corta(); await q.evaluate(() => document.querySelector('#tabbar [data-vista="inicio"]').click()); await q.gasto(7, "nuevo"); await q.edita(() => q.fill("#edMonto", "36")); await p.elimina(); A.ok(await subio(w, 1)); await q.vuelve(); A.ok(await q.pide()); A.deepEqual(l(), ["Pan 5", "nuevo 7"]);
    await q.click("#dudaNo"); await q.waitForTimeout(400); await q.evaluate(() => document.querySelector('#tabbar [data-vista="inicio"]').click()); await q.sale(); await q.entra(ANA); A.ok(await q.pide()); A.deepEqual(l(), ["Pan 5", "nuevo 7"]); await q.elige("equipo"); A.deepEqual(l(), ["Mercado 36", "Pan 5", "nuevo 7"]);
  });
  caso("el reloj adelantado de un equipo no decide: pregunta igual", async (w) => {
    const { n, q, docs, l } = w; q.corta(); await q.edita(() => q.fill("#edMonto", "40")); Object.assign(docs()[M], { monto: 31, ed: Date.now() + 864e5 }); n.filas[F].version++; n.filas[F].datos.w = "z"; await q.vuelve(); A.ok(await q.pide()); await q.elige("equipo"); A.deepEqual(l(), ["Mercado 40", "Pan 5"]);
  });
  caso("si se pierde la respuesta de la nube y se vuelve a editar, no es un conflicto", async (w) => {
    const { n, q, l } = w; const r = n.ruta; let pierde = true; n.ruta = async (x) => { if (pierde && x.request().method() === "PATCH") { pierde = false; const d = x.request().postDataJSON(); n.filas[F] = { datos: JSON.parse(JSON.stringify(d.datos)), version: d.version }; return x.abort(); } return r(x); };
    await q.context().route((y) => y.hostname !== "localhost", (x) => n.ruta(x));
    await q.edita(() => q.fill("#edMonto", "35")); A.ok(await espera(() => l().includes("Mercado 35"))); await q.edita(() => q.fill("#edMonto", "37")); await q.vuelve(); await q.evaluate(() => dispatchEvent(new Event("online"))); A.ok(await espera(() => l().includes("Mercado 37"))); A.equal(pierde, false); A.equal(await q.evaluate((k) => localStorage.getItem(k), K), null);
  });
  await Promise.all(P);
});
