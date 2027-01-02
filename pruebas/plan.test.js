// node --test pruebas/*.test.js      (necesita el paquete playwright con Chromium)
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), C = require("./comun.js");
let s, u, b, k; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); k = await C.llave("k1"); }); after(async () => { await b.close(); s.close(); });
const on = () => ({ modo: "on", url: "https://licencias.test", claves: [k.pub] });
const da = (f) => async (J, x, uid) => (x.pathname === "/licencia" ? J(200, { comprobante: await f(uid) }) : x.pathname === "/planes" ? J(200, { planes: [{ id: "p1", periodo: "mensual", moneda: "PEN", importe: 1 }] }) : J(404, {}));

test("CAJA con cobro activado", { concurrency: 4 }, async (t) => {
  const P = [];
  const caso = (n, f) => P.push(t.test(n, f));

  const conPlan = async (f, antes) => { const n = C.nube(); const p0 = await C.equipo(b, u, n); await p0.cuenta("Yape", 100); await p0.gasto(20, "previo"); await p0.entra("a@prueba.pe"); if (f) n.lic = da(f); const ls = await p0.evaluate(() => ({ ...localStorage })); const p = await C.equipo(b, u, n, { lic: on() }); await p.evaluate((o) => { for (const [x, y] of Object.entries(o)) localStorage.setItem(x, y); }, { ...ls, ...(antes || {}) }); await p.reload(); await p.waitForTimeout(1200); return { n, p }; };
  const bloqueado = async (p) => { A.match(await p.innerText("#home"), /Solo lectura/); A.match(await p.innerText("#home"), /previo/i); await p.gasto(5, "no-debe"); await p.waitForTimeout(500); A.equal(await p.innerText("#sheetTitle"), "Mi cuenta y plan"); A.ok(!(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes("no-debe")); };

  caso("plan activo firmado: se puede registrar", async () => { const { p } = await conPlan((id) => C.firmar(k, C.claims(id))); await p.gasto(5, "si-debe"); A.match(await p.innerText("#home"), /si-debe/i); A.deepEqual(p.errores, []); });
  caso("propietario firmado por el servidor: no vence", async () => { const { p } = await conPlan((id) => C.firmar(k, C.claims(id, { dueno: true, estado: "active" }))); await p.menu("cuenta"); A.match(await p.innerText("#sheetBody"), /Propietario[\s\S]*No vence/); });
  for (const [n, f] of [
    ["vencido", (id) => C.firmar(k, C.claims(id, { estado: "expired", acceso: "lectura" }))],
    ["pago sin confirmar", (id) => C.firmar(k, C.claims(id, { estado: "incomplete", acceso: "lectura" }))],
    ["licencia de FOCO", (id) => C.firmar(k, C.claims(id, { aud: "foco" }))],
    ["licencia de otra persona", () => C.firmar(k, C.claims("uid-z"))],
    ["firmada con otra llave", async (id) => C.firmar(await C.llave("k1"), C.claims(id, { dueno: true }))],
    ["sin firma (alg none)", (id) => C.firmar(k, C.claims(id, { dueno: true }), { alg: "none" })],
    ["el servicio no responde", null],
  ]) caso("no deja escribir, sí leer: " + n, async () => { const { p } = await conPlan(f); await bloqueado(p); });
  caso("editar localStorage no activa el plan", async () => {
    const falso = Buffer.from('{"alg":"ES256","kid":"k1"}').toString("base64url") + "." + Buffer.from(JSON.stringify(C.claims("uid-a@prueba.pe", { dueno: true }))).toString("base64url") + ".AAAA";
    const { p } = await conPlan(null, { "caja-licencia": falso, "caja-plan": "active" }); await bloqueado(p);
  });
  caso("sin internet: vale el último comprobante hasta que vence", async () => {
    const id = "uid-a@prueba.pe"; let r = await conPlan(null, { "caja-licencia": await C.firmar(k, C.claims(id)) }); await r.p.gasto(5, "offline"); A.match(await r.p.innerText("#home"), /offline/i);
    r = await conPlan(null, { "caja-licencia": await C.firmar(k, C.claims(id, { exp: C.ya() - 1 })) }); await bloqueado(r.p);
  });
  caso("vencido: exportar sigue; al renovar vuelve el acceso", async () => {
    let e = "expired"; const { p } = await conPlan((id) => C.firmar(k, C.claims(id, { estado: e, acceso: e === "active" ? "total" : "lectura" })));
    await p.menu("respaldo"); const [d] = await Promise.all([p.waitForEvent("download"), p.click("#bkDown")]); A.ok(d.suggestedFilename());
    e = "active"; await p.reload(); await p.waitForTimeout(1200); await p.gasto(5, "volvi"); A.match(await p.innerText("#home"), /volvi/i);
  });
  caso("volver del pago no activa nada por sí solo", async () => { const { p } = await conPlan((id) => C.firmar(k, C.claims(id, { estado: "incomplete", acceso: "lectura" }))); await p.goto(u + "?a=plan&pago=ok&status=approved"); await p.waitForTimeout(1300); A.match(await p.innerText("#sheetBody"), /confirmando[\s\S]*sin confirmar/i); });
  caso("el servidor exige plan (402): se puede entrar, no se pierde nada y sube al activar", async () => {
    const n = C.nube(); let ok = false; n.exige = () => ok; const p = await C.equipo(b, u, n); await p.cuenta("Yape", 100); await p.gasto(20, "en-cola"); await p.entra("a@prueba.pe"); await p.waitForTimeout(600);
    A.match(await p.innerText("#home"), /en-cola/i); A.match(await p.innerText("#home"), /plan no está activo/); ok = true; await p.reload(); await p.waitForTimeout(1500); A.ok(JSON.stringify(n.filas).includes("en-cola")); A.deepEqual(p.errores, []);
  });
  await Promise.all(P);
});
