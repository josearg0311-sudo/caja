// Pagos manuales en la app: lado del cliente y panel del propietario, con un servicio falso en memoria. Las reglas reales se prueban en saas-core/pruebas/manual.test.mjs.
// SERVICIO=ruta.js usa otro servicio (por ejemplo, el real sobre Postgres).
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), C = require("./comun.js"), FOTOS = process.env.FOTOS, AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
let s, u, b, k; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); k = await C.llave("k1"); }); after(async () => { await b.close(); s.close(); });
const DUENO = "dueno@prueba.pe", CLI = "a@prueba.pe", on = () => ({ modo: "on", url: "https://licencias.test", claves: [k.pub] }), ya = () => new Date().toISOString();
function falso() {
  const d = { planes: [], metodos: [], sol: [], hasta: {}, aud: [], n: 0 }, abiertas = ["pendiente", "en_revision"];
  return async (J, x, uid, q) => {
    const c = q.method() === "POST" ? q.postDataJSON() : {}, r = x.pathname.slice(1), due = uid === "uid-" + DUENO, mias = d.sol.filter((z) => z.uid === uid).reverse(), no = (m) => J(422, { mensaje: m });
    if (r.startsWith("admin") && !due) return J(403, { mensaje: "Solo el propietario puede hacer esto." });
    if (r === "licencia") return J(200, { comprobante: await C.firmar(k, C.claims(uid, due ? { dueno: true } : d.hasta[uid] ? { manual: true, periodo_fin: d.hasta[uid] } : { estado: "incomplete", acceso: "lectura", periodo: undefined, periodo_fin: undefined })) });
    if (r === "planes") return J(200, { cobro: "manual", planes: d.planes });
    if (r === "pagos") return J(200, { solicitudes: mias, metodos: mias.some((z) => abiertas.includes(z.estado)) ? d.metodos : [] });
    if (r === "admin-lanzamiento") return J(200, { dias: 60, anunciado: d.an || null, fin: d.an ? d.an + 60 * 86400 : null, actuales: 2, vieron: 1, con_plan: 0, correos: ["a@prueba.pe", "b@prueba.pe"], sin_ver: ["b@prueba.pe"], pedidos: d.ped || (d.ped = [{ id: "r1", correo: "c@prueba.pe", cuenta_desde: ya() }]), hay_plan: !!d.planes.length, hay_medio: !!d.metodos.length });
    if (r === "admin-anunciar") d.an = C.ya();
    if (r === "admin-reconocer") d.ped = [];
    if (r === "admin") return J(200, { revision: d.sol.filter((z) => z.estado === "en_revision"), pendientes: d.sol.filter((z) => z.estado === "pendiente"), historial: d.sol.filter((z) => z.decidido), clientes: Object.entries(d.hasta).map(([i, h]) => ({ correo: i.slice(4), estado: "active", periodo: "mensual", periodo_fin: new Date(h * 1000).toISOString() })), planes: d.planes, metodos: d.metodos, gracia: 0, auditoria: d.aud });
    if (r === "admin-plan") { if (!(+c.importe > 0)) return J(400, { mensaje: "Revisa el importe." }); d.planes = d.planes.filter((p) => p.periodo !== c.periodo).concat({ id: "p" + ++d.n, prueba_dias: 0, ...c }); }
    if (r === "admin-metodo") { if (c.tipo === "yape" && !/^9\d{8}$/.test(c.numero)) return no("El celular debe tener 9 dígitos y empezar con 9."); d.metodos = d.metodos.filter((m) => m.id !== c.id); if (c.activo !== false) d.metodos.push({ ...c, id: "m" + ++d.n, banco: c.banco || null, cci: c.cci || null }); }
    if (r === "solicitar") { const p = d.planes.find((z) => z.id === c.plan); d.sol.push({ ...p, id: "s" + ++d.n, uid, correo: uid.slice(4), codigo: "CAJA-0000000" + d.n, estado: "pendiente", version: 1, operacion: null, creado: ya() }); }
    const z = d.sol.find((y) => y.id === c.id);
    if (r === "reportar") { if (c.operacion.length < 4) return no("Revisa el número de operación: entre 4 y 20 letras o números."); Object.assign(z, { estado: "en_revision", version: z.version + 1, metodo: c.metodo, tipo: d.metodos.find((m) => m.id === c.metodo).tipo, operacion: c.operacion, fecha_pago: c.fecha }); }
    if (r === "desistir") z.estado = "desistido";
    if (r === "admin-decidir") { if (c.version !== z.version || c.operacion !== z.operacion || c.fecha !== z.fecha_pago || c.metodo !== z.metodo) return J(409, { mensaje: "El cliente cambió los datos mientras los revisabas. No se guardó tu decisión. Actualiza la solicitud y revísala otra vez." }); if (c.accion === "aprobar") { if (+c.importe !== +z.importe) return no("El importe recibido no coincide con el del plan. No se activó nada."); d.hasta[z.uid] = C.ya() + 30 * 86400; Object.assign(z, { estado: "aprobado", anulable: true, desde: ya(), hasta: new Date(d.hasta[z.uid] * 1000).toISOString() }); } else { z.estado = c.accion === "anular" ? "anulado" : "rechazado"; z.motivo = c.motivo; z.anulable = false; if (c.accion === "anular") delete d.hasta[z.uid]; } z.version++; z.decidido = ya(); d.aud.unshift({ id: ++d.n, fecha: ya(), quien: "propietario", accion: { aprobar: "pago_aprobado", rechazar: "pago_rechazado", anular: "pago_anulado" }[c.accion], codigo: z.codigo }); }
    return J(200, { ok: true });
  };
}
const graves = async (p) => { await p.waitForTimeout(400); await p.evaluate(AXE); return p.evaluate(async () => (await axe.run("#sheet", { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] })).violations.filter((v) => ["critical", "serious"].includes(v.impact)).map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target + " " + ((n.any[0] && n.any[0].data && n.any[0].data.contrastRatio) || "")).join(" | "))); };

test("pagos manuales", { concurrency: 3 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, f));
  const abre = async (correo, lic, o = {}) => { const n = C.nube(); n.lic = lic; const p = await C.equipo(b, u, n, { lic: on(), ...o }); await p.entra(correo); return p; };
  const panel = async (p) => { await p.menu("cuenta"); await p.click("[data-cta=propietario]"); await p.waitForSelector("#poRaiz"); }, hoja = (p) => p.innerText("#sheetBody"), dicePanel = (p, re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector("#sheetBody").innerText), re.source);
  const foto = async (p, n) => { if (FOTOS) { await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${n}.png` }); } };
  const configura = async (p) => { await panel(p); await p.click("[data-v=ajustes]"); await p.waitForTimeout(400); await p.fill("#pr-mensual", "7,50"); await p.click('[data-h=plan][data-id=mensual]'); await dicePanel(p, /Precio guardado/); await p.click('[data-h=edita][data-id=nuevo]'); A.equal(await p.locator("#me-b").isVisible(), false, "Yape no pide banco"); await p.fill("#me-n", "TITULAR DE PRUEBA"); await p.fill("#me-c", "123"); await p.click("[data-h=metodo]"); await dicePanel(p, /9 dígitos/); A.equal(await p.inputValue("#me-n"), "TITULAR DE PRUEBA"); await p.fill("#me-c", "900000001"); await p.click("[data-h=metodo]"); await dicePanel(p, /Medio de pago guardado/); };
  const solicita = async (c) => { await c.menu("cuenta"); await c.click("[data-pide]"); await c.waitForSelector("#pgOp"); }, reporta = async (c, op) => { await c.selectOption("#pgMet", { index: 1 }); await c.fill("#pgOp", op); await c.click("[data-pago=reportar]"); };
  const nuevo = () => (process.env.SERVICIO ? require(process.env.SERVICIO)(k) : falso()), servicio = nuevo();   // con SERVICIO, correr un caso por base

  caso("de punta a punta: configurar, solicitar, registrar, aprobar, usar, anular", async () => {
    const p = await abre(DUENO, servicio); await configura(p); await foto(p, "1-ajustes"); A.deepEqual(await graves(p), []);
    const c = await abre(CLI, servicio); await solicita(c); A.match(await hoja(c), /CAJA-[\s\S]*S\/ 7\.50[\s\S]*900000001/); await foto(c, "2-pagar"); A.deepEqual(await graves(c), []); A.equal(await c.locator("#sheet input[type=file]").count(), 0, "no se suben capturas");
    await c.fill("#pgOp", "1"); await c.selectOption("#pgMet", { index: 1 }); await c.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await c.waitForTimeout(500); A.equal(await c.inputValue("#pgOp"), "1", "volver de Yape no borra lo escrito");
    await c.click("[data-pago=reportar]"); await dicePanel(c, /entre 4 y 20/); await reporta(c, "123456"); await dicePanel(c, /Estamos verificando tu pago/i); A.match(await c.innerText("#home"), /Solo lectura/); await foto(c, "3-verificando");
    await p.click("[data-v=revision]"); await dicePanel(p, /123456/); await foto(p, "4-revisar"); A.deepEqual(await graves(p), []); await p.click("[data-h=aprobar]"); await dicePanel(p, /Escribe el importe/); await p.fill('[id^="im-"]', "7.00"); await p.click("[data-h=aprobar]"); await dicePanel(p, /no coincide/); await p.fill('[id^="im-"]', "7.50"); await p.click("[data-h=aprobar]"); await dicePanel(p, /El plan ya está activo/);
    await c.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await dicePanel(c, /Activo[\s\S]*Vence/); A.doesNotMatch(await hoja(c), /Se renueva\b/); A.doesNotMatch(await c.innerText("#home"), /Solo lectura/); await foto(c, "5-activo"); A.deepEqual(await graves(c), []);
    for (const v of ["clientes", "historial"]) { await p.click(`[data-v=${v}]`); await dicePanel(p, v === "clientes" ? /a@prueba\.pe[\s\S]*Activo/ : /Pago aprobado/); await foto(p, "6-" + v); A.deepEqual(await graves(p), []); }
    await p.click("summary"); await p.fill('[id^="mo-"]', "Pago devuelto"); await p.click("[data-h=anular]"); await dicePanel(p, /Pago anulado/); await c.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await dicePanel(c, /Pago devuelto/); await c.waitForFunction(() => /Solo lectura/.test(document.querySelector("#home").innerText)); A.deepEqual([...p.errores, ...c.errores], []);
  });
  caso("el cliente cambia la fecha mientras el propietario revisa: hay que actualizar antes de aprobar", async () => {
    const f = nuevo(), quien = "b@prueba.pe", p = await abre(DUENO, f), c = await abre(quien, f); await configura(p); await solicita(c); await reporta(c, "444444"); await dicePanel(c, /verificando/i);
    await p.click("[data-v=revision]"); await dicePanel(p, /444444/); const ayer = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10); await c.click("[data-pago=corregir]"); await c.fill("#pgFe", ayer); await c.click("[data-pago=reportar]"); await dicePanel(c, /verificando/i);
    await p.fill('[id^="im-"]', "7.50"); await p.click("[data-h=aprobar]"); await dicePanel(p, /cambió los datos mientras los revisabas/); A.equal(await p.locator("[data-h=aprobar]:visible").count(), 0, "no se puede insistir sin actualizar"); await foto(p, "7-cambio"); A.deepEqual(await graves(p), []); A.match(await c.innerText("#home"), /Solo lectura/);
    await p.click("[data-h=actualiza]"); await dicePanel(p, /Solicitud actualizada/); A.equal(await p.inputValue('[id^="im-"]'), "", "el importe se escribe otra vez"); await p.fill('[id^="im-"]', "7.50"); await p.click("[data-h=aprobar]"); await dicePanel(p, /El plan ya está activo/); A.deepEqual([...p.errores, ...c.errores], []);
  });
  caso("lanzamiento: nada corre hasta confirmar; después, plazo, avance y pedidos", async () => {
    const p = await abre(DUENO, falso()); await configura(p); await p.click("[data-v=lanzamiento]"); await dicePanel(p, /Todavía no se anuncia/i); await foto(p, "8-antes"); A.deepEqual(await graves(p), []); await p.click("[data-h=anunciar]"); await dicePanel(p, /Escribe ANUNCIAR para confirmar\.[\s\S]*Todavía no se anuncia/i);
    p.acepta = false; await p.fill("#an-c", "ANUNCIAR"); await p.click("[data-h=anunciar]"); await p.waitForTimeout(400); A.match(await hoja(p), /Todavía no se anuncia/i); p.acepta = true; await p.click("[data-h=anunciar]"); await dicePanel(p, /El plazo empezó ahora[\s\S]*Gratis hasta/); await foto(p, "9-despues"); A.deepEqual(await graves(p), []); await p.click("[data-h=reconoce]"); await dicePanel(p, /Usuario reconocido/); A.equal(await p.locator("[data-h=reconoce]").count(), 0); A.deepEqual(p.errores, []);
  });
  caso("rechazo con motivo y cancelar la solicitud", async () => {
    const f = falso(), p = await abre(DUENO, f), c = await abre(CLI, f); await configura(p); await solicita(c); await reporta(c, "222222"); await dicePanel(c, /verificando/i); await c.click("[data-pago=corregir]"); A.equal(await c.inputValue("#pgOp"), "222222"); await c.fill("#pgOp", "333333"); await c.click("[data-pago=reportar]"); await dicePanel(c, /333333/);
    await p.click("[data-v=revision]"); await dicePanel(p, /333333/); await p.click("[data-h=rechazar]"); await dicePanel(p, /Escribe el motivo/); await p.fill('[id^="mo-"]', "<b>No llegó</b>"); await p.click("[data-h=rechazar]"); await dicePanel(p, /Pago rechazado/);
    await c.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await dicePanel(c, /<b>No llegó<\/b>/); await c.click("[data-pide]"); await c.waitForSelector("#pgOp"); await c.click("[data-pago=desistir]"); await dicePanel(c, /Elige tu plan/i); A.deepEqual([...p.errores, ...c.errores], []);
  });
  caso("un cliente no ve el panel, y si fuerza la dirección el servidor lo rechaza", async () => {
    const c = await abre(CLI, falso()); await c.menu("cuenta"); A.equal(await c.locator("[data-cta=propietario]").count(), 0); await c.goto(u + "?a=propietario"); await dicePanel(c, /Solo el propietario/); A.equal(await c.locator("#poRaiz").count(), 0);
  });
  caso("apagado (como hoy): ni precios, ni pagos, ni panel, ni una llamada al servicio", async () => {
    const n = C.nube(), p = await C.equipo(b, u, n); await p.cuenta("Yape", 100); await p.gasto(5, "libre"); await p.entra(CLI); await p.menu("cuenta"); A.match(await hoja(p), /CAJA no cobra/); A.equal(await p.locator("[data-pide], [data-pago], [data-cta=propietario]").count(), 0); await p.goto(u + "?a=propietario"); await dicePanel(p, /todavía no está instalado/); A.ok(!n.pedidos.some((x) => /licencia|planes|pagos|admin/.test(x))); A.match(fs.readFileSync(__dirname + "/../index.html", "utf8"), /const LIC = \{ modo: "off", url: "", claves: \[\]/);
  });
  for (const [n, ancho, alto] of [["tablet", 820, 1180], ["escritorio", 1440, 900]]) caso("panel y pago caben en " + n, async () => {
    const f = falso(), p = await abre(DUENO, f, { ancho, alto }), c = await abre(CLI, f, { ancho, alto }); await configura(p); await solicita(c); for (const x of [p, c]) { const q = await x.locator("#sheet").boundingBox(); A.ok(q.x >= 0 && q.x + q.width <= ancho && q.y >= 0); A.ok((await x.evaluate(() => { const e = document.querySelector("#sheetBody"); return e.scrollWidth - e.clientWidth; })) <= 1); } await foto(p, n + "-panel"); await foto(c, n + "-pago");
  });
  await Promise.all(P);
});
