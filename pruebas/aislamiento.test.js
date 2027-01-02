// node --test pruebas/aislamiento.test.js      Dos personas en un mismo equipo: nada de una puede verse ni subir con la otra
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const ANA = "ana@prueba.pe", BETO = "beto@prueba.pe", SUYO = { [ANA]: /CtaAna|movAna|fotoAna/, [BETO]: /CtaBeto|movBeto/ };
// la misma nube falsa, con un interruptor para cortar la conexión
const nube = () => { const n = C.nube(), r = n.ruta; n.ruta = (x) => (n.cortada && new URL(x.request().url()).hostname.endsWith("supabase.co") ? x.abort() : r(x)); return n; };
const fila = (n, e) => JSON.stringify(n.filas["uid-" + e] || {}), veo = async (p) => (await p.innerText("#home")) + (await p.evaluate(() => document.getElementById("chat").textContent));
const docs = (q, foto) => { const m = { kind: "mov", ts: 1798800000000, tipo: "out", monto: 7, desc: "mov" + q, cat: "Comida", cuenta: "c" + q, ...(foto ? { foto } : {}) }; return { cuentas: [{ id: "c" + q, nombre: "Cta" + q, inicial: 100, moneda: "PEN" }], movs: [{ id: "m1798800000000", ...m }] }; };
const siembra = async (p, q, foto) => { await p.evaluate((d) => localStorage.setItem("caja-v5", JSON.stringify({ libros: [{ id: "principal", nombre: "Personal" }], data: { principal: { metas: [], limites: {}, fijos: [], ...d } } })), docs(q, foto)); await p.reload(); await p.waitForTimeout(500); };
const enNube = (n, e, q) => { const { cuentas, movs: [{ id, ...m }] } = docs(q); n.filas["uid-" + e] = { version: 1, datos: { w: "x", docs: { ajustes: { cuentas }, [id]: m } } }; };
const aparte = (p, e) => p.evaluate((k) => localStorage.getItem(k) || "", "caja-v5-de-uid-" + e);
const espera = async (f) => { for (let i = 0; i < 40; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
// quien está dentro ve lo suyo, no ve lo ajeno, y cada fila de la nube tiene solo lo de su dueño
async function limpio(p, n, e) { const otro = e === ANA ? BETO : ANA; A.ok(await espera(async () => SUYO[e].test(await veo(p))), e + " ve lo suyo"); A.doesNotMatch(await veo(p), SUYO[otro]); A.doesNotMatch(fila(n, ANA), SUYO[BETO]); A.doesNotMatch(fila(n, BETO), SUYO[ANA]); }

test("aislamiento entre personas", { concurrency: 4 }, async (t) => {
  const P = [], caso = (n, f, o = {}) => P.push(t.test(n, o, f));
  for (const [x, y, q] of [[ANA, BETO, "Ana"], [BETO, ANA, "Beto"]]) caso(`${x} sale, entra ${y}, y vuelven a turnarse`, async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, q); enNube(n, y, q === "Ana" ? "Beto" : "Ana");
    for (const e of [x, y, x, y]) { await p.entra(e); await limpio(p, n, e); await p.sale(); } A.deepEqual(p.errores, []);
  });
  caso("crear una cuenta nueva no hereda lo de la anterior", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA); await p.sale();
    await p.menu("sincronizar"); await p.fill("#sbMail", BETO); await p.fill("#sbPass", "clave-de-prueba"); await p.click("#sbUp"); await p.responde(); await p.waitForTimeout(1200);
    A.doesNotMatch(await veo(p), SUYO[ANA]); A.doesNotMatch(fila(n, BETO), SUYO[ANA]); A.match(fila(n, ANA), /movAna/);
  });
  caso("salir sin conexión conserva lo pendiente, y solo sube con su dueño", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA);
    n.cortada = true; await p.gasto(3, "movAna-sin-red"); await p.sale(); A.doesNotMatch(await p.local(), /movAna/); A.match(await aparte(p, ANA), /movAna-sin-red/); A.doesNotMatch(fila(n, ANA), /sin-red/);
    n.cortada = false; enNube(n, BETO, "Beto"); await p.entra(BETO); await limpio(p, n, BETO); await p.sale(); await p.entra(ANA); A.ok(await espera(() => /movAna-sin-red/.test(fila(n, ANA)))); await limpio(p, n, ANA);
  });
  caso("si la otra persona no logra entrar, nada cambia en el equipo", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await p.sale(); const antes = await p.local() + await aparte(p, ANA);
    n.cortada = true; await p.menu("sincronizar"); await p.fill("#sbMail", BETO); await p.fill("#sbPass", "clave-de-prueba"); await p.click("#sbIn"); await p.waitForTimeout(900);
    A.equal(await p.local() + await aparte(p, ANA), antes); A.match(antes, /movAna/); A.match(await p.innerText("#codeMsg"), /necesitas internet/); A.equal(await p.evaluate(() => localStorage.getItem("caja-supa")), null);
  });
  caso("la foto de un voucher no sube a la cuenta de otra persona, y el service worker no guarda datos", async () => {
    const n = nube(), p = await C.equipo(b, u, n, { sw: "allow" }); await p.evaluate(() => navigator.serviceWorker.ready);
    await p.evaluate(() => new Promise((ok, mal) => { const r = indexedDB.open("caja-fotos"); r.onerror = mal; r.onupgradeneeded = () => { for (const x of ["fotos", "share"]) if (!r.result.objectStoreNames.contains(x)) r.result.createObjectStore(x); }; r.onsuccess = () => { const c = document.createElement("canvas"); c.width = c.height = 40; c.toBlob((i) => { const q = r.result.transaction("fotos", "readwrite"); q.objectStore("fotos").put({ blob: i, thumb: i }, "fotoAna"); q.oncomplete = () => { r.result.close(); ok(); }; }, "image/jpeg"); }; }));
    await siembra(p, "Ana", "fotoAna"); await p.entra(ANA); A.ok(await espera(() => n.pedidos.some((x) => x.includes("uid-ana") && x.includes("fotoAna"))), "sube con su dueña"); await p.sale();
    await p.entra(BETO); await p.waitForTimeout(4000); A.ok(!n.pedidos.some((x) => x.includes("uid-beto") && x.includes("fotoAna")));
    A.deepEqual(await p.evaluate(async () => { const o = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (new URL(r.url).origin !== location.origin) o.push(r.url); return o; }), []);
  });
  const sesion = (p) => p.evaluate(() => (JSON.parse(localStorage.getItem("caja-supa") || "null") || {}).uid || ""), otra = async (p, sorda) => { const q = await p.context().newPage(); q.cargas = 0; q.on("load", () => q.cargas++); if (sorda) await q.addInitScript(() => { for (const ev of ["storage", "focus", "pageshow", "visibilitychange"]) addEventListener(ev, (e) => { if (!window.despierta) e.stopImmediatePropagation(); }, true); }); await q.goto(u); await q.waitForTimeout(900); q.setDefaultTimeout(6000); return q; };
  const anota = async (q, d) => { await q.click('#home .ac4 [data-tk="out"]'); await q.click('[data-tkk="6"]'); await q.fill("#tkN", d); await q.click("#tkOk"); await q.click('[data-tks="Comida"]'); await q.waitForTimeout(300); };
  caso("con otra pestaña abierta, esta pasa sola a la cuenta nueva", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA); enNube(n, BETO, "Beto");
    const q = await otra(p); await p.bringToFront(); await p.sale(); await p.entra(BETO); await limpio(p, n, BETO); await limpio(q, n, BETO); const c = q.cargas; await q.waitForTimeout(1500); A.equal(q.cargas, c, "no se queda recargando");
  });
  caso("una pestaña congelada no lee ni escribe en la cuenta nueva, y al despertar cambia", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA); enNube(n, BETO, "Beto");
    const q = await otra(p, true); await p.bringToFront(); await p.sale(); await p.entra(BETO); await q.bringToFront(); A.match(await veo(q), SUYO[ANA], "sigue congelada con Ana"); await anota(q, "movAna-tarde"); await q.waitForTimeout(3000);
    A.doesNotMatch(fila(n, BETO), SUYO[ANA]); A.doesNotMatch(await veo(q), SUYO[BETO]); A.doesNotMatch(await q.evaluate(() => localStorage.getItem("caja-sync-cache") || ""), SUYO[ANA]);
    await Promise.all([q.waitForEvent("load"), q.evaluate(() => { window.despierta = true; window.dispatchEvent(new Event("focus")); })]); await limpio(q, n, BETO); await q.close();
    await p.bringToFront(); await p.sale(); await p.entra(ANA); A.ok(await espera(() => /movAna-tarde/.test(fila(n, ANA))), "lo anotado tarde vuelve con su dueña"); await limpio(p, n, ANA);
  });
  caso("lo pendiente sin conexión en la otra pestaña sube solo con su dueña", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA); enNube(n, BETO, "Beto"); const q = await otra(p);
    n.cortada = true; await q.bringToFront(); await anota(q, "movAna-otra"); await p.bringToFront(); await p.waitForTimeout(400); await p.sale(); n.cortada = false; await p.entra(BETO); await p.waitForTimeout(2500); await limpio(p, n, BETO); await p.sale(); await p.entra(ANA); A.ok(await espera(() => /movAna-otra/.test(fila(n, ANA))));
  });
  caso("una renovación que llega tarde no repone la sesión anterior", async () => {
    const n = nube(), r = n.ruta; const retenidas = []; let retiene = false; n.ruta = async (x) => { if (retiene && /refresh_token/.test(x.request().url()) && (x.request().postData() || "").includes("R-ana")) await new Promise((ok) => retenidas.push(ok)); return r(x); };
    const p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA); const q = await otra(p, true); retiene = true;
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("caja-supa")); s.exp = 0; localStorage.setItem("caja-supa", JSON.stringify(s)); }); await q.bringToFront(); await anota(q, "movAna-renueva"); A.ok(await espera(() => retenidas.length), "la renovación quedó esperando");
    await p.bringToFront(); await p.sale(); await p.entra(BETO); retiene = false; retenidas.forEach((ok) => ok()); await p.waitForTimeout(1200); A.equal(await sesion(p), "uid-" + BETO); A.doesNotMatch(fila(n, BETO), SUYO[ANA]);
  });
  caso("la misma persona en dos pestañas: se ponen al día y no se recargan", async () => {
    const n = nube(), p = await C.equipo(b, u, n); await siembra(p, "Ana"); await p.entra(ANA); await limpio(p, n, ANA); const q = await otra(p), c = q.cargas;
    await p.bringToFront(); await p.gasto(3, "movAna-uno"); await q.bringToFront(); await anota(q, "movAna-dos"); A.ok(await espera(() => /movAna-uno/.test(fila(n, ANA)) && /movAna-dos/.test(fila(n, ANA)))); A.ok(await espera(async () => /movAna-uno/.test(await veo(q)))); A.equal(q.cargas, c);
  });
  caso("cerrar sesión también la cierra en el servidor, y solo esa", async () => {
    const n = nube(), r = n.ruta, v = []; n.ruta = (x) => { const q = x.request(); if (q.method() === "POST" && q.url().includes("/logout")) v.push([new URL(q.url()).search, q.headers().authorization]); return r(x); };
    const p = await C.equipo(b, u, n); await p.entra(ANA); await p.sale(); A.deepEqual(v, [["?scope=local", "Bearer T-" + ANA]]); A.equal(await sesion(p), "");
  });
  await Promise.all(P);
});
