// node --test pruebas/versiones.test.js      Ir y volver entre la versión publicada (v101, copia exacta en publicada-v101.html.gz) y esta, en el mismo equipo
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), path = require("path"), zlib = require("zlib"), C = require("./comun.js");
const V101 = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "publicada-v101.html.gz"))).toString();
let b; before(async () => { b = await C.chromium.launch(); }); after(async () => { await b.close(); });
const ANA = "ana@prueba.pe", BETO = "beto@prueba.pe", T = 1798800000000, M = "m" + T, CLAVE = "clave-de-prueba";
const mov = (monto, desc, o = {}) => ({ kind: "mov", ts: T, tipo: "out", monto, desc, cat: "Comida", texto: "", cuenta: "a", ...o });
const espera = async (f) => { for (let i = 0; i < 50; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
// un equipo cuyo sitio puede cambiar de versión; n.cortada deja sin internet
async function mundo() {
  const o = { vieja: false }, { s, u } = await C.servir({ "/index.html": (x) => (o.vieja ? V101 : x) }), n = C.nube(), r = n.ruta; n.ruta = (x) => (n.cortada && new URL(x.request().url()).hostname.endsWith("supabase.co") ? x.abort() : r(x));
  for (const [e, d, k] of [[ANA, "Mercado", 0], [BETO, "DeBeto", 7]]) n.filas["uid-" + e] = { version: 1, datos: { app: "CAJA", w: "x", docs: { ajustes: { cuentas: [{ id: "a", nombre: "Yape", inicial: 100, moneda: "PEN" }], metas: [], limites: {}, fijos: [] }, ["m" + (T + k)]: mov(30, d, { ts: T + k }), ["m" + (T + 6e4 + k)]: mov(5, d + "2", { ts: T + 6e4 + k }) } } };
  const p = await C.equipo(b, u, n);
  p.version = async (v) => { o.vieja = v === "vieja"; await p.reload(); await p.waitForSelector("#home > *", { state: "attached" }); A.equal(await p.evaluate(() => /aparteN/.test(document.documentElement.innerHTML)), v !== "vieja", "versión servida"); await p.waitForTimeout(900); };
  p.entraVieja = async (e) => { await p.menu("sincronizar"); await p.fill("#sbMail", e); await p.fill("#sbPass", CLAVE); await Promise.all([p.waitForEvent("load", { timeout: 15000 }), p.click("#sbIn")]); await p.waitForTimeout(1200); };
  p.saleVieja = async () => { await p.menu("sincronizar"); await Promise.all([p.waitForEvent("load", { timeout: 15000 }), p.click("#sbOut", { timeout: 9000 })]); await p.waitForTimeout(700); };
  p.edita = async (id, f) => { await p.evaluate((i) => { const x = document.createElement("button"); x.dataset.editmov = i; document.getElementById("chat").append(x); x.click(); x.remove(); }, id); await p.waitForTimeout(150); await f(); await p.click("#edSave"); await p.waitForTimeout(400); };
  p.elimina = async (id) => { await p.evaluate((i) => { document.querySelector('#tabbar [data-vista="movs"]').click(); document.querySelector(`[data-mvd="${i}"]`).click(); }, id); await p.click("#mdDel"); await p.click("#mdDel"); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('#tabbar [data-vista="inicio"]').click()); };
  p.aparte = (e = ANA) => p.evaluate((k) => localStorage.getItem(k) || "", "caja-v5-de-uid-" + e); p.pide = () => espera(() => p.evaluate(() => document.getElementById("sheetTitle").textContent === "Revisa estos cambios" && !document.getElementById("sheet").hidden)); p.hoja = () => p.innerText("#sheetBody");
  const docs = (e = ANA) => n.filas["uid-" + e].datos.docs, l = (e) => Object.entries(docs(e)).filter(([, v]) => v.kind === "mov").map(([, m]) => m.desc + " " + m.monto).sort();
  // Ana sale con cambios sin subir en esta versión; se repone la publicada y Ana entra con ella
  const ida = async (f) => { await p.entra(ANA); n.cortada = true; await f(); await p.sale(); n.cortada = false; await p.version("vieja"); await p.entraVieja(ANA); };
  return { n, p, o, docs, l, ida, fin: async () => { await p.context().close(); s.close(); } };
}
const BASE = ["Mercado 30", "Mercado2 5"];

test("ida y vuelta entre versiones", { concurrency: 4 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, async () => { const w = await mundo(); try { await f(w); A.deepEqual(w.p.errores, []); } finally { await w.fin(); } }));
  caso("el caso de la auditoría: lo pendiente vuelve solo al reponer la versión nueva, una sola vez", async ({ p, l, ida }) => {
    await ida(() => p.gasto(3, "pendiente")); A.deepEqual(l(), BASE); await p.version("nueva"); A.ok(await espera(() => l().length === 3)); A.deepEqual(l(), [...BASE, "pendiente 3"]); A.ok(await espera(async () => !(await p.aparte())));
    await p.sale(); await p.entra(ANA); await p.reload(); await p.waitForTimeout(1500); A.deepEqual(l(), [...BASE, "pendiente 3"]);
  });
  caso("sin conexión al volver, sale otra vez con más pendientes: se conservan los dos y suben una vez", async ({ n, p, l, ida }) => {
    await ida(() => p.gasto(3, "pendiente")); n.cortada = true; await p.version("nueva"); await p.gasto(4, "segundo"); p.dialogos.length = 0; await p.sale(); A.match(p.dialogos[0], /sin subir: 2 cambios/); const x = await p.aparte(); A.match(x, /[Pp]endiente/); A.match(x, /[Ss]egundo/); A.deepEqual(l(), BASE);
    n.cortada = false; await p.entra(ANA); A.ok(await espera(() => l().length === 4)); A.deepEqual(l(), [...BASE, "pendiente 3", "segundo 4"]); await p.reload(); await p.waitForTimeout(1500); A.equal(l().length, 4); A.equal(await p.aparte(), "");
  });
  caso("una edición y una eliminación pendientes también vuelven", async ({ p, l, ida, docs }) => {
    await ida(async () => { await p.edita(M, () => p.fill("#edMonto", "35")); await p.elimina("m" + (T + 6e4)); }); A.deepEqual(l(), BASE); await p.version("nueva"); A.ok(await espera(() => l().length === 1)); A.deepEqual(l(), ["Mercado 35"]); A.ok(docs()[M], "mismo identificador");
  });
  for (const [que, sel, queda] of [["lo de este equipo", "equipo", "Mercado 35"], ["lo de la cuenta", "cuenta", "Mercado 36"]]) caso(`el mismo movimiento editado en las dos versiones: pregunta, y conservar ${que} deja uno`, async ({ p, l, ida }) => {
    await ida(() => p.edita(M, () => p.fill("#edMonto", "35"))); await p.edita(M, () => p.fill("#edMonto", "36")); A.ok(await espera(() => l().includes("Mercado 36"))); await p.version("nueva"); A.ok(await p.pide()); const h = await p.hoja(); A.match(h, /En este equipo: Mercado, −S\/ 35/); A.match(h, /En tu cuenta: Mercado, −S\/ 36/); A.deepEqual(l(), ["Mercado 36", "Mercado2 5"], "nada cambia antes de elegir");
    await p.click(`[data-el=${sel}]`); A.ok(await espera(async () => !(await p.aparte()))); A.deepEqual(l(), [queda, "Mercado2 5"]); await p.reload(); await p.waitForTimeout(1500); A.deepEqual(l(), [queda, "Mercado2 5"]);
  });
  caso("decidir después: nada se pierde ni se aplica, y se vuelve a preguntar aunque salga y entre", async ({ p, l, ida }) => {
    await ida(() => p.edita(M, () => p.fill("#edMonto", "35"))); await p.elimina(M); A.ok(await espera(() => l().length === 1)); await p.version("nueva"); A.ok(await p.pide()); A.match(await p.hoja(), /En tu cuenta: ya no está/); await p.click("#dudaNo"); await p.waitForTimeout(400);
    await p.sale(); A.match(await p.aparte(), /"monto":35/); await p.entra(ANA); A.ok(await p.pide()); A.deepEqual(l(), ["Mercado2 5"]); await p.click("[data-el=equipo]"); A.ok(await espera(async () => !(await p.aparte()))); A.deepEqual(l(), ["Mercado 35", "Mercado2 5"]);
  });
  caso("si no vio su gasto en la versión anterior y lo anotó otra vez, pregunta antes de repetirlo", async ({ p, l, ida }) => {
    await ida(() => p.gasto(3, "taxi")); await p.gasto(3, "taxi"); A.ok(await espera(() => l().includes("taxi 3"))); await p.version("nueva"); A.ok(await p.pide()); A.match(await p.hoja(), /anotado dos veces/); A.deepEqual(l(), [...BASE, "taxi 3"]); await p.click("[data-el=cuenta]"); A.ok(await espera(async () => !(await p.aparte()))); A.deepEqual(l(), [...BASE, "taxi 3"]);
  });
  caso("dos gastos iguales pendientes del mismo día son dos: no pregunta", async ({ p, l, ida }) => {
    await ida(async () => { await p.gasto(3, "taxi"); await p.gasto(3, "taxi"); }); await p.version("nueva"); A.ok(await espera(() => l().length === 4)); A.deepEqual(l(), [...BASE, "taxi 3", "taxi 3"]);
  });
  caso("la foto pendiente vuelve con su movimiento y sube solo a la cuenta de su dueña", async ({ n, p, l, ida, docs }) => {
    await p.evaluate(() => new Promise((ok, mal) => { const r = indexedDB.open("caja-fotos"); r.onerror = mal; r.onupgradeneeded = () => { for (const x of ["fotos", "share"]) if (!r.result.objectStoreNames.contains(x)) r.result.createObjectStore(x); }; r.onsuccess = () => { const c = document.createElement("canvas"); c.width = c.height = 40; c.toBlob((i) => { const q = r.result.transaction("fotos", "readwrite"); q.objectStore("fotos").put({ blob: i, thumb: i }, "fotoAna"); q.oncomplete = () => { r.result.close(); ok(); }; }); }; }));
    await ida(async () => { await p.gasto(3, "con-foto"); await p.evaluate(() => { const c = JSON.parse(localStorage["caja-sync-cache"]); c.pending.at(-1).v.foto = "fotoAna"; localStorage["caja-sync-cache"] = JSON.stringify(c); }); await p.reload(); await p.waitForTimeout(700); });
    await p.saleVieja(); await p.evaluate(() => localStorage.removeItem("caja-v5")); await p.reload(); await p.entraVieja(BETO); await p.waitForTimeout(3000); await p.version("nueva"); A.ok(!n.pedidos.some((x) => /uid-beto.*fotoAna/.test(x))); A.deepEqual(l(BETO), ["DeBeto 30", "DeBeto2 5"], "Beto no recibe nada de Ana"); A.match(await p.aparte(), /fotoAna/);
    await p.sale(); await p.entra(ANA); A.ok(await espera(() => l().length === 3)); A.ok(Object.values(docs()).some((m) => m.foto === "fotoAna")); A.ok(await espera(() => n.pedidos.some((x) => /uid-ana.*fotoAna/.test(x)))); A.ok(!n.pedidos.some((x) => /uid-beto.*fotoAna/.test(x)));
  });
  caso("sale en la versión anterior y quedan sus datos a la vista: al decir «son míos» no revive lo eliminado ni repite", async ({ p, l, ida }) => {
    await ida(async () => { await p.elimina("m" + (T + 6e4)); await p.edita(M, () => p.fill("#edMonto", "35")); }); await p.saleVieja(); await p.version("nueva"); await p.entra(ANA); A.match(p.pregunto, /2 movimientos/); A.ok(await espera(() => l().length === 1)); A.deepEqual(l(), ["Mercado 35"]);
  });
  caso("editado sin conexión en la versión anterior y salida sin conexión: pregunta y queda uno", async ({ n, p, l, ida }) => {
    await ida(() => p.edita(M, () => p.fill("#edMonto", "35"))); n.cortada = true; await p.edita(M, () => p.fill("#edMonto", "36")); await p.saleVieja(); n.cortada = false; await p.version("nueva"); await p.entra(ANA); A.ok(await p.pide()); A.deepEqual(l(), ["Mercado 36", "Mercado2 5"]); await p.click("[data-el=equipo]"); A.ok(await espera(async () => !(await p.aparte()))); A.deepEqual(l(), ["Mercado 35", "Mercado2 5"]);
  });
  caso("con la sesión abierta y cambios sin subir, pasar a la anterior y volver no pierde nada", async ({ n, p, l }) => {
    await p.entra(ANA); n.cortada = true; await p.gasto(3, "uno"); await p.version("vieja"); await p.gasto(4, "dos"); await p.version("nueva"); await p.gasto(6, "tres"); n.cortada = false; await p.reload(); A.ok(await espera(() => l().length === 5)); A.deepEqual(l(), [...BASE, "dos 4", "tres 6", "uno 3"]);
  });
  caso("una copia que no se puede leer no se borra, y avisa", async ({ p, l }) => {
    await p.evaluate(() => localStorage.setItem("caja-v5-de-uid-ana@prueba.pe", '{"sync":{"pending":[{"id":"m1","v":{"desc":"cortado')); await p.entra(ANA); A.ok(await espera(async () => /no puedo leer/.test(await p.innerText("#toast")))); await p.gasto(3, "sigue"); await p.waitForTimeout(1800); await p.sale(); await p.entra(ANA);
    const k = await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("caja-v5-ilegible-")).map(([, v]) => v)); A.equal(k.length, 1); A.match(k[0], /cortado/); A.deepEqual(l(), [...BASE, "sigue 3"]); await p.menu("sincronizar"); A.match(await p.hoja(), /no se puede leer\. No se borró/);
  });
  caso("si la nube rechaza o no responde al recuperar, lo apartado sigue y avisa", async ({ n, p, l, ida }) => {
    await ida(() => p.gasto(3, "pendiente")); const r = n.ruta; n.ruta = (x) => r(x); n.exige = () => false; await p.version("nueva"); A.ok(await espera(async () => /No pude recuperar.*Siguen en este equipo/.test(await p.innerText("#toast")))); A.match(await p.aparte(), /[Pp]endiente/); A.deepEqual(l(), BASE);
    await p.menu("sincronizar"); A.match(await p.hoja(), /Hay 1 cambio de antes sin recuperar/); n.exige = null; await p.click("#sbRev"); A.ok(await espera(() => l().length === 3)); A.equal(l().filter((x) => x === "pendiente 3").length, 1); A.ok(await espera(async () => !(await p.aparte())));
  });
  caso("dos pestañas abiertas recuperan a la vez: sube una sola vez", async ({ p, l, ida }) => {
    await ida(() => p.gasto(3, "pendiente")); await p.version("vieja"); const q = await p.context().newPage(); q.on("pageerror", (e) => p.errores.push(e.message)); await Promise.all([p.version("nueva"), (async () => { await p.waitForTimeout(60); await q.goto(p.url()); })()]); A.ok(await espera(() => l().length === 3)); A.ok(await espera(async () => !(await p.aparte()))); await p.waitForTimeout(2000); A.deepEqual(l(), [...BASE, "pendiente 3"]);
  });
  caso("monto cambiado aquí; categoría y foto cambiadas en otro equipo: quedan los tres cambios, sin preguntar", async ({ n, p, l, ida, docs }) => {
    await ida(() => p.edita(M, () => p.fill("#edMonto", "35"))); docs()[M] = { ...docs()[M], cat: "Salud", foto: "fotoOtra" }; n.filas["uid-" + ANA].version++; n.filas["uid-" + ANA].datos.w = "z"; await p.version("nueva"); A.ok(await espera(async () => !(await p.aparte()))); const m = docs()[M]; A.deepEqual([m.monto, m.cat, m.foto], [35, "Salud", "fotoOtra"]); A.equal(l().length, 2);
  });
  await Promise.all(P);
});
