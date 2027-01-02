// node --test pruebas/cuentas.test.js      Al salir, la pantalla queda vacía y lo de cada quien aparte; lo anotado sin cuenta nunca se asigna solo
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const ANA = "ana@prueba.pe", BETO = "beto@prueba.pe", ts = 1798800000000, mov = (monto, desc, o = {}) => ({ kind: "mov", ts, tipo: "out", monto, desc, cat: "Comida", texto: "", cuenta: "cA", ...o });
const nube = () => { const n = C.nube(), r = n.ruta; n.ruta = (x) => (n.corta && n.corta(x.request()) ? x.abort() : r(x)); return n; }, sinRed = (q) => q.url().includes("supabase.co");
const pone = (n, e, movs, cta = "CtaDe" + e.slice(0, 3)) => { n.filas["uid-" + e] = { version: 1, datos: { app: "CAJA", w: "x", docs: { ajustes: { cuentas: [{ id: "cA", nombre: cta, inicial: 100, moneda: "PEN" }], metas: [], limites: {}, fijos: [] }, ...structuredClone(movs) } } }; };
const docs = (n, e) => (n.filas["uid-" + e] || { datos: { docs: {} } }).datos.docs, movs = (n, e) => Object.entries(docs(n, e)).filter(([k]) => /^m\d/.test(k)), desc = (n, e) => movs(n, e).map(([, m]) => m.desc.toLowerCase()).sort();
const ls = (p, k) => p.evaluate((x) => localStorage.getItem(x) || "", k), veo = async (p) => (await p.innerText("body")) + (await p.evaluate(() => document.getElementById("home").textContent + document.getElementById("chat").textContent));
const espera = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const siembra = async (p, m, cta = "CtaSuelta") => { await p.evaluate(([x, c]) => localStorage.setItem("caja-v5", JSON.stringify({ libros: [{ id: "principal", nombre: "Personal" }], data: { principal: { cuentas: [{ id: "cA", nombre: c, inicial: 100, moneda: "PEN" }], metas: [], limites: {}, fijos: [], movs: Object.entries(x).map(([id, v]) => ({ id, ...v })) } } })), [m, cta]); await p.reload(); await p.waitForTimeout(500); };
const pregunta = async (p, e, boton = "#sbIn") => { await p.menu("sincronizar"); await p.fill("#sbMail", e); await p.fill("#sbPass", "clave-de-prueba"); await p.click(boton); await p.waitForSelector("#sbMios"); };
const foto = (p, k) => p.evaluate((key) => new Promise((ok, mal) => { const r = indexedDB.open("caja-fotos"); r.onerror = mal; r.onsuccess = () => { const c = document.createElement("canvas"); c.width = c.height = 40; c.toBlob((i) => { const q = r.result.transaction("fotos", "readwrite"); q.objectStore("fotos").put({ blob: i, thumb: i }, key); q.oncomplete = () => { r.result.close(); ok(); }; }, "image/jpeg"); }; }), k);
const borra = async (p, id) => { await p.click('#tabbar [data-vista="movs"]'); await p.click(`[data-mvd="${id}"]:visible`); await p.click("#mdDel"); await p.click("#mdDel"); await p.waitForTimeout(200); await p.click('#tabbar [data-vista="inicio"]'); };

test("cierre de sesión y datos sin cuenta", { concurrency: 4 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, async () => f(nube())));
  caso("A sale: pantalla vacía; B entra y no ve ni cambia nada de A; A vuelve y recupera todo igual", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "secreto-ana"), m1798800060000: mov(50.5, "sueldo-ana", { tipo: "in", ts: ts + 6e4 }) }); pone(n, BETO, { m1798800000000: mov(3, "cosa-beto") }); const p = await C.equipo(b, u, n), suyo = structuredClone(docs(n, ANA));
    await p.entra(ANA); A.match(await veo(p), /secreto-ana/i); A.equal(p.pregunto, ""); const antes = await p.innerText("#home"); await p.sale();
    A.match(p.dialogos.at(-1), /pantalla queda vacía[\s\S]*necesitas internet[\s\S]*no están cifrados/); A.match(await p.innerText("#home"), /Bienvenido[\s\S]*guardados aparte[\s\S]*internet/); A.doesNotMatch(await veo(p), /secreto-ana|sueldo-ana|CtaDeana/i);
    for (const v of ["movs", "ana"]) { await p.click(`#tabbar [data-vista="${v}"]`); await p.waitForTimeout(200); A.doesNotMatch(await veo(p), /secreto-ana|sueldo-ana|CtaDeana/i); } await p.click('#tabbar [data-vista="inicio"]');
    await p.menu("sincronizar"); A.match(await p.innerText("#sheetBody"), /a•••@prueba\.pe[\s\S]*sin cifrar[\s\S]*Para entrar necesitas internet/); A.ok(!(await p.innerText("#sheetBody")).includes(ANA)); await p.click("#sheetX"); await p.waitForTimeout(300);
    await p.entra(BETO); A.equal(p.pregunto, "", "no hay nada sin cuenta que preguntar"); A.match(await veo(p), /cosa-beto/i); A.doesNotMatch(await veo(p), /secreto-ana|sueldo-ana|CtaDeana/i); await p.gasto(4, "otra-beto"); A.ok(await espera(() => desc(n, BETO).includes("otra-beto"))); await p.sale(); A.doesNotMatch(await veo(p), /beto/i);
    A.deepEqual(docs(n, ANA), suyo); A.equal(n.filas["uid-" + ANA].version, 1); await p.entra(ANA); A.equal(await p.innerText("#home"), antes, "los mismos saldos y movimientos"); A.deepEqual(docs(n, ANA), suyo); A.deepEqual(p.errores, []);
  });
  caso("salir sin conexión con altas, edición, borrado y foto: nada se pierde, nada va a B, y el borrado no reaparece", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "ana-edita"), m1798800060000: mov(9, "ana-borra", { ts: ts + 6e4 }) }); pone(n, BETO, {}); const p = await C.equipo(b, u, n); await p.entra(ANA); await p.waitForTimeout(600); n.corta = sinRed;
    await p.gasto(3, "ana-nueva"); const id = await p.evaluate(() => JSON.parse(localStorage.getItem("caja-sync-cache")).pending[0].id); await foto(p, "fotoana"); await p.evaluate(([i]) => { const x = document.createElement("button"); x.dataset.editmov = i; document.getElementById("chat").append(x); x.click(); x.remove(); }, ["m1798800000000"]); await p.fill("#edMonto", "8"); await p.click("#edSave"); await p.waitForTimeout(300); await borra(p, "m1798800060000");
    await p.evaluate((i) => { const c = JSON.parse(localStorage.getItem("caja-sync-cache")); c.pending.find((o) => o.id === i).v.foto = "fotoana"; localStorage.setItem("caja-sync-cache", JSON.stringify(c)); }, id); await p.reload(); await p.waitForTimeout(700);
    await p.sale(); A.match(p.dialogos.at(-1), /sin subir: 3 cambios y 1 foto/); A.equal(n.filas["uid-" + ANA].version, 1); A.doesNotMatch(await veo(p), /ana-/i); n.corta = null;
    await p.entra(BETO); await p.waitForTimeout(3500); A.deepEqual(movs(n, BETO), []); A.ok(!n.pedidos.some((x) => x.includes("uid-beto") && x.includes("fotoana"))); await p.sale();
    await p.entra(ANA); A.ok(await espera(() => n.pedidos.some((x) => x.includes("uid-ana") && x.includes("fotoana"))), "la foto sube con su dueña"); await p.waitForTimeout(1500); A.deepEqual(desc(n, ANA), ["ana-edita", "ana-nueva"]); A.equal(docs(n, ANA).m1798800000000.monto, 8); A.doesNotMatch(await veo(p), /ana-borra/i); A.equal(await ls(p, "caja-v5-de-uid-" + ANA), "");
  });
  caso("anotado sin cuenta y entra otra persona: pregunta, se guarda aparte, y después su dueña lo recupera y lo junta", async (n) => {
    pone(n, BETO, { m1798800060000: mov(3, "cosa-beto") }); pone(n, ANA, {}); const p = await C.equipo(b, u, n); await p.cuenta("Yape", 40); await p.gasto(5, "suelto-uno"); await p.gasto(6, "suelto-dos"); const v0 = n.filas["uid-" + BETO].version;
    await pregunta(p, BETO); A.match(await p.innerText("#sbDe"), /2 movimientos y 1 cuenta/); A.equal(await ls(p, "caja-supa"), "", "todavía no entra"); A.equal(n.filas["uid-" + BETO].version, v0); p.mio = false; await p.responde(); await p.waitForTimeout(1500);
    A.deepEqual(desc(n, BETO), ["cosa-beto"]); A.doesNotMatch(await veo(p), /suelto-/i); await p.menu("sincronizar"); A.match(await p.innerText("#sheetBody"), /sin cuenta: 2 movimientos y 1 cuenta/); await p.click("#sheetX"); await p.waitForTimeout(300); await p.sale(); A.doesNotMatch(await veo(p), /suelto-/i);
    await p.menu("sincronizar"); await p.click("[data-sinc]"); await p.waitForTimeout(500); A.match(await veo(p), /suelto-uno/i); await p.reload(); await p.waitForTimeout(500); A.match(await veo(p), /suelto-dos/i); A.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("caja-v5-de-sin-")).length), 0);
    p.mio = true; await p.entra(ANA); A.match(p.pregunto, /2 movimientos/); A.deepEqual(desc(n, ANA), ["suelto-dos", "suelto-uno"]); A.deepEqual(desc(n, BETO), ["cosa-beto"]); A.deepEqual(p.errores, []);
  });
  caso("recuperar con la sesión abierta junta una sola vez, aunque se repita", async (n) => {
    pone(n, ANA, { m1798800060000: mov(3, "ya-estaba") }); const p = await C.equipo(b, u, n); await p.cuenta("Yape", 40); await p.gasto(5, "suelto"); p.mio = false; await p.entra(ANA); const k = await p.evaluate(() => Object.keys(localStorage).find((x) => x.startsWith("caja-v5-de-sin-"))), copia = await ls(p, k);
    for (let i = 0; i < 2; i++) { await p.evaluate(([a, v]) => localStorage.setItem(a, v), [k, copia]); await p.menu("sincronizar"); await p.click("[data-sinc]"); A.match(p.dialogos.at(-1), /Juntar 1 movimiento[\s\S]*ana@prueba\.pe/); await p.waitForTimeout(2500); A.deepEqual(desc(n, ANA), ["suelto", "ya-estaba"]); A.equal(docs(n, ANA).ajustes.cuentas.length, 2); A.equal(await ls(p, k), ""); }
  });
  caso("juntar lo que ya estaba en la cuenta no duplica ni cambia montos", async (n) => {
    const M = { m1798800000000: mov(7, "uno"), "m1798800000000-abc": mov(7, "uno"), m1798800060000: mov(20, "dos", { tipo: "in", ts: ts + 6e4 }) }; pone(n, ANA, M); const p = await C.equipo(b, u, n); await siembra(p, { ...M, "m1798800120000-nuevo": mov(2.25, "tres", { ts: ts + 12e4 }) });
    for (let i = 0; i < 3; i++) { if (i) { await p.sale(); await siembra(p, M); } await p.entra(ANA); A.match(p.pregunto, i ? /3 movimientos/ : /4 movimientos/); await p.waitForTimeout(1000); A.deepEqual(movs(n, ANA).map(([id, m]) => [id, m.monto]).sort(), [["m1798800000000", 7], ["m1798800000000-abc", 7], ["m1798800060000", 20], ["m1798800120000-nuevo", 2.25]]); }
  });
  caso("dos movimientos distintos con el mismo identificador antiguo: al juntar quedan los dos, una vez", async (n) => {
    pone(n, ANA, { m1798800000000: mov(37.5, "voucher-uno") }); const p = await C.equipo(b, u, n);
    for (let i = 0; i < 2; i++) { await siembra(p, { m1798800000000: mov(12, "voucher-dos") }); await p.entra(ANA); await p.waitForTimeout(800); A.deepEqual(movs(n, ANA).map(([, m]) => [m.desc, m.monto]).sort(), [["voucher-dos", 12], ["voucher-uno", 37.5]]); A.equal(docs(n, ANA).m1798800000000.monto, 37.5, "el que estaba no cambia"); await p.sale(); }
  });
  caso("cancelar la pregunta: no entra y nada cambia; crear cuenta también pregunta", async (n) => {
    const p = await C.equipo(b, u, n); await p.cuenta("Yape", 40); await p.gasto(5, "suelto"); const antes = await p.local(); await pregunta(p, BETO, "#sbUp"); A.match(await p.innerText("#sbDe"), /1 movimiento y 1 cuenta/); await p.click("#sbNada"); await p.waitForTimeout(400);
    A.match(await p.innerText("#codeMsg"), /No entraste/); A.equal(await p.local(), antes); A.equal(await ls(p, "caja-supa"), ""); A.deepEqual(n.filas, {}); A.ok(n.pedidos.some((x) => x.includes("logout"))); await p.reload(); A.match(await veo(p), /suelto/i);
  });
  caso("lo anotado después de que A salió no va a A sin preguntar", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "de-ana") }); const p = await C.equipo(b, u, n); await p.entra(ANA); await p.sale(); await p.cuenta("Plin", 9); await p.gasto(2, "de-otro"); p.mio = false; await p.entra(ANA); A.match(p.pregunto, /1 movimiento y 1 cuenta/); await p.waitForTimeout(1500); A.deepEqual(desc(n, ANA), ["de-ana"]); A.match(await veo(p), /de-ana/i); A.doesNotMatch(await veo(p), /de-otro/i);
  });
  caso("si se corta la red a mitad de la entrada, no entra y conserva todo", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "de-ana") }); const p = await C.equipo(b, u, n); await p.entra(ANA); n.corta = sinRed; await p.gasto(3, "pendiente-ana"); await p.sale(); const ap = await ls(p, "caja-v5-de-uid-" + ANA); await p.cuenta("Plin", 9); await p.gasto(2, "suelto"); const loc = await p.local();
    n.corta = (q) => q.url().includes("/rest/"); await pregunta(p, ANA); await p.click("#sbAparte"); await p.waitForTimeout(1200); A.match(await p.innerText("#codeMsg"), /necesitas internet/); A.equal(await ls(p, "caja-supa"), ""); A.equal(await p.local(), loc); A.equal(await ls(p, "caja-v5-de-uid-" + ANA), ap); A.equal(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("caja-v5-de-sin-")).length), 0);
    n.corta = null; await p.reload(); await p.waitForTimeout(500); p.mio = false; await p.entra(ANA); A.deepEqual(desc(n, ANA), ["de-ana", "pendiente-ana"]);
  });
  caso("equipo sin espacio: no cierra la sesión a medias", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "de-ana") }); const p = await C.equipo(b, u, n); await p.entra(ANA); await p.evaluate(() => { let x = "x".repeat(1e6); for (let i = 0; x.length; ) { try { localStorage.setItem("relleno" + i, x); i++; } catch (e) { x = x.slice(0, Math.floor(x.length / 2)); } } });
    await p.menu("sincronizar"); await p.click("#sbOut"); A.ok(await espera(async () => /No pude cerrar la sesión/.test(await p.innerText("#toast"))), "lo avisa"); A.notEqual(await ls(p, "caja-supa"), ""); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("relleno")) localStorage.removeItem(k); }); await p.reload(); await p.waitForTimeout(700); A.match(await veo(p), /de-ana/i); await p.sale(); A.doesNotMatch(await veo(p), /de-ana/i); await p.entra(ANA); A.match(await veo(p), /de-ana/i);
  });
  caso("equipo que viene de versiones anteriores: no reaparece nada al salir, y lo que tenía dueño queda aparte", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "de-ana") }); const p = await C.equipo(b, u, n), viejo = JSON.stringify({ cuentas: [{ id: "cA", nombre: "CtaVieja", inicial: 1, moneda: "PEN" }], movs: [{ id: "m1", ...mov(1, "muy-viejo") }] });
    await p.entra(ANA); await p.evaluate((v) => { localStorage.setItem("caja-v4", v); localStorage.setItem("caja-v5", JSON.stringify({ libros: [], data: { principal: JSON.parse(v) } })); }, viejo); await p.sale(); A.doesNotMatch(await veo(p), /CtaVieja|muy-viejo|de-ana/i);
    await siembra(p, { "m1798800060000": mov(4, "anterior-beto") }); await p.evaluate(() => localStorage.setItem("caja-dueno", JSON.stringify({ uid: "uid-beto@prueba.pe", email: "beto@prueba.pe" }))); await p.reload(); await p.waitForTimeout(500); A.doesNotMatch(await veo(p), /anterior-beto/i); await p.entra(ANA); A.equal(p.pregunto, ""); A.deepEqual(desc(n, ANA), ["de-ana"]); await p.sale(); await p.entra(BETO); A.deepEqual(desc(n, BETO), ["anterior-beto"]);
  });
  caso("un cambio pendiente no pisa una edición posterior hecha en otro equipo", async (n) => {
    pone(n, ANA, { m1798800000000: mov(7, "de-ana") }); const p = await C.equipo(b, u, n); await p.entra(ANA); n.corta = sinRed; await p.evaluate(() => { const x = document.createElement("button"); x.dataset.editmov = "m1798800000000"; document.getElementById("chat").append(x); x.click(); x.remove(); }); await p.fill("#edMonto", "8"); await p.click("#edSave"); await p.waitForTimeout(300); await p.sale(); n.corta = null;
    Object.assign(docs(n, ANA).m1798800000000, { monto: 9, ed: Date.now() + 1000 }); n.filas["uid-" + ANA].version = 2; await p.entra(ANA); await p.waitForTimeout(1500); A.equal(docs(n, ANA).m1798800000000.monto, 9);
  });
  caso("la foto de lo guardado aparte no sube a la cuenta de otra persona", async (n) => {
    pone(n, BETO, {}); const p = await C.equipo(b, u, n); await siembra(p, { m1798800000000: mov(7, "suelto", { foto: "fotosuelta" }) }); await foto(p, "fotosuelta"); p.mio = false; await p.entra(BETO); await p.waitForTimeout(4000); A.ok(!n.pedidos.some((x) => x.includes("fotosuelta"))); await p.sale(); await p.menu("sincronizar"); await p.click("[data-sinc]"); await p.waitForTimeout(400); p.mio = true; await p.entra(ANA); A.ok(await espera(() => n.pedidos.some((x) => x.includes("uid-ana") && x.includes("fotosuelta"))), "sube con quien la reconoció");
  });
  await Promise.all(P);
});
