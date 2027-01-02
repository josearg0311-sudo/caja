// Pagos manuales sobre Postgres real, sin ninguna pasarela. Corre después de saas.test.mjs, en la misma base desechable.
// PGURL=postgres://…/base node --test saas-core/pruebas/manual.test.mjs       Todos los datos son inventados.
import { test, before } from "node:test"; import A from "node:assert/strict"; import { execFileSync, execFile } from "node:child_process"; import { webcrypto as wc, randomUUID } from "node:crypto"; import { createRequire } from "node:module"; import { promisify } from "node:util";
import { servicio, validador } from "../functions/_shared/nucleo.js"; import { pasarela } from "../functions/_shared/pasarelas.js";
const lic = createRequire(import.meta.url)("../../licencia.js"), D = new URL("..", import.meta.url).pathname, ISS = "https://auth.prueba/auth/v1", OTRO = "https://rr.prueba/auth/v1";
const arg = (x) => [process.env.PGURL, "-XqtA", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", ...x], mal = (e) => { const m = /ERROR:\s+(\w{5}): (.*)/.exec(e.stderr) || []; throw Object.assign(new Error(e.stderr), { code: m[1], mensaje: m[1] === "P0422" ? m[2] : undefined }); };
const psql = (q, ...x) => { try { return execFileSync("psql", arg(q ? ["-c", q] : x), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); } catch (e) { mal(e); } }, psqlA = (q) => promisify(execFile)("psql", arg(["-c", q])).then((r) => r.stdout.trim(), mal);
const lit = (v) => (v === null || v === undefined ? "null" : "'" + String(v).replace(/'/g, "''") + "'"), como = (rol, sub, q) => psql(`begin; set local role ${rol}; set local request.jwt.claims = '${JSON.stringify({ iss: ISS, sub, role: rol })}'; ${q}; commit`);
const red = async (url, o) => { const t = o.headers.Authorization.slice(7).split("."), sub = JSON.parse(atob(t[1])).sub; A.ok(new URL(url).host.endsWith(".prueba"), "no sale a ninguna pasarela"); return new Response(JSON.stringify({ id: sub, email: sub.slice(0, 8) + "@prueba.pe" }), { status: t[2] === "ok" ? 200 : 401 }); };
const DUENO = randomUUID(); let at, pub, logs = [];
const pide = async (m, r, sub, b, iss = ISS, f = "ok") => { const x = await at(new Request("https://s.prueba/saas" + r, { method: m, headers: { authorization: "Bearer x." + btoa(JSON.stringify({ iss, sub })) + "." + f }, body: b && JSON.stringify({ producto: "caja", ...b }) })); return { st: x.status, ...(await x.json()) }; };
const bien = async (...a) => { const r = await pide(...a); A.equal(r.st, 200, JSON.stringify(r)); return r; }, no = async (re, ...a) => { const r = await pide(...a); A.equal(r.st, 422, JSON.stringify(r)); A.match(r.mensaje, re); };
const estado = async (sub) => lic.verificar((await bien("GET", "/licencia?producto=caja", sub)).comprobante, [pub], { uid: sub }), ver = (sub) => bien("GET", "/pagos?producto=caja", sub), panel = () => bien("GET", "/admin?producto=caja", DUENO), planes = async (s = DUENO) => Object.fromEntries((await bien("GET", "/planes?producto=caja", s)).planes.map((p) => [p.periodo, p]));
const hoy = (d = 0) => new Date(Date.now() - d * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Lima" }); let nop = 100000; const op = () => "OP" + ++nop;
const solicita = async (sub, p = "mensual") => (await bien("POST", "/solicitar", sub, { plan: (await planes(sub))[p].id })).id;
const reporta = async (sub, id, o = {}) => { const m = (await ver(sub)).metodos[0].id, x = { id, metodo: m, operacion: op(), fecha: hoy(), ...o }; await bien("POST", "/reportar", sub, x); return x; };
// lo que el propietario tiene en pantalla al abrir la solicitud
const visto = async (id) => { const v = await panel(), s = [...v.revision, ...v.pendientes, ...v.historial].find((x) => x.id === id); return { id, version: s.version, operacion: s.operacion, fecha: s.fecha_pago, metodo: s.metodo }; }, decide = (ref, accion, x) => pide("POST", "/admin-decidir", DUENO, { ...ref, accion, ...x });
const aprueba = async (id, operacion, importe) => decide({ ...(await visto(id)), operacion }, "aprobar", { importe }); const precio = { mensual: "7.50", anual: "70" };
const paga = async (sub, p = "mensual") => { const id = await solicita(sub, p), r = await reporta(sub, id), x = await aprueba(id, r.operacion, precio[p]); A.equal(x.st, 200, x.mensaje); return id; };
const mueve = (sub, dias) => psql(`update saas.license_periods set ancla = ancla - interval '${dias} days', desde = desde - interval '${dias} days', hasta = hasta - interval '${dias} days' where account_id = saas.cuenta('${ISS}','${sub}')`);

before(async () => {
  for (const f of ["002_caja_exige_plan.down", "004_transicion.down", "003_pagos_manuales.down", "003_pagos_manuales", "004_transicion", "002_caja_exige_plan"]) psql(null, "-f", `${D}sql/${f}.sql`);
  psql("update saas.launches set anunciado = now() - interval '61 days', fin = now() - interval '1 day'"); psql("update saas.plans set activo = false; update saas.products set gracia_dias = 0");
  const k = await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), j = await wc.subtle.exportKey("jwk", k.privateKey); pub = { kid: "k1", x: j.x, y: j.y };
  const rpc = async (n, a) => { const r = await psqlA(`set role service_role; select to_jsonb(public.${n}(${Object.entries(a).map(([x, v]) => x + " => " + lit(v)).join(", ")}))`); return r && r !== '""' ? JSON.parse(r) : null; };
  at = servicio({ rpc, rutas: "usuario", usuario: validador([{ iss: ISS, apikey: "k", productos: ["caja", "foco"] }, { iss: OTRO, apikey: "k", productos: ["rr", "caja"] }], red), pasarela: pasarela("", () => A.fail("pidió un secreto de pasarela")), llave: { ...j, kid: "k1" }, horas: 72, retorno: {}, registrar: (m) => logs.push(m) });
  psql(`select saas.dar_acceso_propietario('${ISS}','${DUENO}',array['caja'],'prueba'); select saas.nombrar_propietario('${ISS}','${DUENO}',array['caja'],'prueba')`);
});

test("nada viene puesto: sin precios ni medios no se puede vender; el propietario los configura", async () => {
  const a = randomUUID(), v = await panel(); A.deepEqual([v.planes, v.metodos, v.gracia], [[], [], 0]);
  for (const [x, re] of [[{ periodo: "semanal", moneda: "PEN", importe: "5" }, /mensual o anual/], [{ periodo: "mensual", moneda: "EUR", importe: "5" }, /moneda/], [{ periodo: "mensual", moneda: "PEN", importe: "0" }, /precio/]]) await no(re, "POST", "/admin-plan", DUENO, x);
  for (const i of ["-1", "1e3", "abc", "1.234", null]) A.equal((await pide("POST", "/admin-plan", DUENO, { periodo: "mensual", moneda: "PEN", importe: i })).st, 400);
  for (const p of ["mensual", "anual"]) await bien("POST", "/admin-plan", DUENO, { periodo: p, moneda: "PEN", importe: precio[p] });
  await no(/medio de pago disponible/, "POST", "/solicitar", a, { plan: (await planes(a)).mensual.id });
  const Y = { tipo: "yape", titular: "TITULAR DE PRUEBA", numero: "900 000 001" }, T = { tipo: "transferencia", titular: "TITULAR DE PRUEBA", banco: "BANCO DE PRUEBA", numero: "00000000000001", cci: "0".repeat(19) + "1", moneda: "PEN" };
  await no(/9 dígitos/, "POST", "/admin-metodo", DUENO, { ...Y, numero: "123" }); await no(/20 dígitos/, "POST", "/admin-metodo", DUENO, { ...T, cci: "12" }); await no(/tarjeta/, "POST", "/admin-metodo", DUENO, { ...T, numero: "4111 1111 1111 1111" }); await no(/tarjeta/, "POST", "/admin-metodo", DUENO, { ...Y, titular: "4111111111111111" });
  await bien("POST", "/admin-metodo", DUENO, Y); await bien("POST", "/admin-metodo", DUENO, T); A.equal((await panel()).metodos.length, 2);
  const pl = await bien("GET", "/planes?producto=caja", a); A.equal(pl.cobro, "manual"); A.equal(pl.planes.length, 2); A.deepEqual((await ver(a)).metodos, [], "los datos de pago solo se ven con una solicitud abierta");
});
test("solicitar y registrar el pago NO activan nada; aprobar sí, con licencia firmada y vigencia exacta", async () => {
  const a = randomUUID(), id = await solicita(a); let v = await ver(a); A.equal(v.solicitudes[0].estado, "pendiente"); A.match(v.solicitudes[0].codigo, /^CAJA-[0-9A-F]{8}$/); A.equal(v.metodos.length, 2); A.equal((await estado(a)).acceso, "lectura");
  await no(/todavía no registró/, "POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "aprobar", operacion: null, importe: "7.50" });
  const r = await reporta(a, id, { operacion: "op-123 456" }); A.equal((await estado(a)).acceso, "lectura", "registrar no da acceso"); A.throws(() => como("authenticated", a, `insert into public.caja_datos values ('${a}','{}',1)`), /PT402/);
  const f = (await panel()).revision.find((s) => s.id === id); A.equal(f.operacion, "OP123456"); A.equal(f.correo, a.slice(0, 8) + "@prueba.pe"); A.equal(f.repetida, false); A.ok(!("account_id" in f));
  await no(/importe recibido no coincide/, "POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "aprobar", operacion: "OP123456", importe: "7.49" }); A.equal((await estado(a)).acceso, "lectura");
  A.equal((await aprueba(id, "OP123456", "7.5")).st, 200); const e = await estado(a); A.equal(e.estado, "active"); A.equal(e.acceso, "total"); A.equal(e.manual, true); A.equal(e.aud, "caja"); A.ok(e.exp <= Date.now() / 1000 + 72 * 3600 + 5);
  const n = new Date(); n.setUTCMonth(n.getUTCMonth() + 1); A.ok(Math.abs(e.periodo_fin * 1000 - n) < 4 * 864e5); como("authenticated", a, `insert into public.caja_datos values ('${a}','{}',1)`);
  await no(/ya se resolvió/, "POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "aprobar", operacion: "OP123456", importe: "7.5" }); A.equal(psql(`select count(*) from saas.license_periods where solicitud_id = '${id}'`), "1"); void r;
});
test("nadie más aprueba: clientes, otros emisores, sesiones falsas y roles de la API", async () => {
  const a = randomUUID(), id = await solicita(a), r = await reporta(a, id);
  const rutas = [["GET", "/admin?producto=caja"], ["POST", "/admin-decidir", { ...(await visto(id)), accion: "aprobar", operacion: r.operacion, importe: "7.5" }], ["POST", "/admin-plan", { periodo: "mensual", moneda: "PEN", importe: "1" }], ["POST", "/admin-plan", { periodo: "mensual", activo: false }], ["POST", "/admin-metodo", { tipo: "yape", titular: "X", numero: "900000009" }], ["POST", "/admin-gracia", { dias: 60 }]];
  for (const [m, x, b] of rutas) { A.equal((await pide(m, x, a, b)).st, 403, x); A.equal((await pide(m, x, DUENO, b, OTRO)).st, 403, "mismo id en otro emisor " + x); A.equal((await pide(m, x, DUENO, b, ISS, "mal")).st, 401, x); }
  A.equal((await pide("GET", "/admin?producto=foco", DUENO)).st, 403, "propietario solo de su producto");
  for (const rol of ["anon", "authenticated"]) for (const q of [`select public.saas_admin_decidir('${ISS}','${DUENO}','caja','${id}','aprobar',2,'${r.operacion}','${r.fecha}','${r.metodo}',7.5,null)`, `select public.saas_mis_pagos('${ISS}','${a}','caja')`, "select * from saas.payment_requests", "select * from saas.payment_methods", `select saas.nombrar_propietario('${ISS}','${a}',array['caja'],'x')`]) A.throws(() => como(rol, a, q), /permission denied/);
  for (const q of [`select saas.nombrar_propietario('${ISS}','${a}',array['caja'],'x')`, "insert into saas.owners values ('foco','x','y')", "select * from saas.license_periods", "update saas.payment_requests set estado='aprobado'"]) A.throws(() => como("service_role", a, q), /permission denied/);
  A.equal((await estado(a)).acceso, "lectura");
});
test("datos del pago: se rechazan tarjetas, fechas imposibles y textos raros", async () => {
  const a = randomUUID(), id = await solicita(a), metodo = (await ver(a)).metodos[0].id, x = { id, metodo, operacion: "123456", fecha: hoy() };
  await no(/tarjeta/, "POST", "/reportar", a, { ...x, operacion: "4111 1111 1111 1111" }); for (const o of ["12", "", "ABCDEF", "1'; drop--", "<b>12345</b>"]) await no(/número de operación/, "POST", "/reportar", a, { ...x, operacion: o });
  await no(/fecha/, "POST", "/reportar", a, { ...x, fecha: hoy(-2) }); await no(/fecha/, "POST", "/reportar", a, { ...x, fecha: hoy(120) }); for (const f of ["2026-02-31", "ayer", null]) A.equal((await pide("POST", "/reportar", a, { ...x, fecha: f })).st, 400);
  await no(/medio con el que pagaste/, "POST", "/reportar", a, { ...x, metodo: randomUUID() }); A.equal((await pide("POST", "/reportar", a, { ...x, id: "1" })).st, 400); A.equal((await ver(a)).solicitudes[0].estado, "pendiente");
});
test("cada cliente solo ve y toca lo suyo", async () => {
  const a = randomUUID(), b = randomUUID(), id = await solicita(a), r = await reporta(a, id); await solicita(b);
  const vb = await ver(b); A.equal(vb.solicitudes.length, 1); A.ok(!JSON.stringify(vb).includes(id) && !JSON.stringify(vb).includes(r.operacion)); A.deepEqual((await pide("GET", "/pagos?producto=caja", a, null, OTRO)).solicitudes, [], "el mismo id en otro emisor es otra persona");
  await no(/No encontramos/, "POST", "/reportar", b, { ...r, operacion: "999999" }); await no(/ya se resolvió/, "POST", "/desistir", b, { id }); A.equal((await ver(a)).solicitudes[0].operacion, r.operacion);
  A.equal((await aprueba(id, r.operacion, "7.5")).st, 200); A.equal((await estado(a)).acceso, "total"); A.equal((await estado(b)).acceso, "lectura"); A.equal(psql(`select count(*) from saas.entitlements where account_id = saas.cuenta('${ISS}','${a}') and product_key <> 'caja'`), "0");
});
test("concurrencia: si el cliente cambia operación, fecha, medio o vuelve a registrar, la aprobación vista antes se rechaza", async (t) => {
  const P0 = (await panel()).metodos, yape = P0.find((m) => m.tipo === "yape").id, banco = P0.find((m) => m.tipo === "transferencia").id;
  for (const [n, cambio] of [["número de operación", () => ({ operacion: op() })], ["fecha, con la misma operación", () => ({ fecha: hoy(1) })], ["medio, con la misma operación", () => ({ metodo: banco })], ["fecha y medio, con la misma operación", () => ({ fecha: hoy(2), metodo: banco })], ["nada, pero lo registró otra vez", () => ({})]]) await t.test("cambia " + n, async () => {
    const a = randomUUID(), id = await solicita(a), r = await reporta(a, id, { metodo: yape }), ref = await visto(id), nuevo = { ...r, ...cambio() }; await bien("POST", "/reportar", a, nuevo);
    for (const [ac, x] of [["aprobar", { importe: "7.50" }], ["rechazar", { motivo: "No llegó" }]]) { const y = await decide(ref, ac, x); A.equal(y.st, 409, ac); A.match(y.mensaje, /Actualiza la solicitud/); }
    A.equal((await ver(a)).solicitudes[0].estado, "en_revision"); A.equal((await estado(a)).acceso, "lectura"); A.equal(psql(`select count(*) from saas.license_periods where solicitud_id='${id}'`), "0"); A.equal(psql(`select count(*) from saas.audit_log where solicitud_id='${id}' and accion in ('pago_aprobado','pago_rechazado')`), "0");
    const v2 = await visto(id); A.equal(v2.version, ref.version + 1); A.deepEqual([v2.operacion, v2.fecha, v2.metodo], [nuevo.operacion, nuevo.fecha, nuevo.metodo]); A.equal((await decide(v2, "aprobar", { importe: "7.50" })).st, 200); A.equal((await estado(a)).acceso, "total");
  });
  await t.test("volver a los datos de antes tampoco vale: cuenta la versión", async () => { const a = randomUUID(), id = await solicita(a), r = await reporta(a, id, { metodo: yape }), ref = await visto(id); await reporta(a, id, { ...r, fecha: hoy(1) }); await reporta(a, id, r); const v = await visto(id); A.deepEqual({ ...v, version: 0 }, { ...ref, version: 0 }); A.equal((await decide(ref, "aprobar", { importe: "7.50" })).st, 409); });
  await t.test("el servidor compara los cuatro datos, no solo la versión", async () => { const a = randomUUID(), id = await solicita(a); await reporta(a, id, { metodo: yape }); const ref = await visto(id); for (const x of [{ version: ref.version - 1 }, { version: 999 }, { operacion: "OTRA99" }, { operacion: null }, { fecha: hoy(3) }, { fecha: null }, { metodo: banco }, { metodo: null }]) A.equal((await decide({ ...ref, ...x }, "aprobar", { importe: "7.50" })).st, 409, JSON.stringify(x)); for (const v of [undefined, null, 0, "2", 1.5]) A.equal((await decide({ ...ref, version: v }, "aprobar", { importe: "7.50" })).st, 400, String(v)); A.equal((await estado(a)).acceso, "lectura"); });
});
// Carreras con transacciones abiertas de verdad: la primera retiene el bloqueo 1,5 s y la segunda llega en medio.
const espera = (ms) => new Promise((z) => setTimeout(z, ms)), SRV = "set local role service_role", lenta = (q) => psqlA(`begin; ${SRV}; select ${q}; select pg_sleep(1.5); commit`);
const sqlAprueba = (f) => `public.saas_admin_decidir('${ISS}','${DUENO}','caja','${f.id}','aprobar',${f.version},'${f.operacion}','${f.fecha}','${f.metodo}',7.50,null)`, sqlReporta = (a, r, x) => { const y = { ...r, ...x }; return `public.saas_reportar('${ISS}','${a}','caja','${y.id}','${y.metodo}','${y.operacion}','${y.fecha}')`; };
const tarda = async (f) => { const t = Date.now(), r = await f(); A.ok(Date.now() - t > 500, "esperó a la otra transacción"); return r; };
test("carrera real: el cliente está guardando un cambio cuando el propietario aprueba", async (t) => {
  const banco = (await panel()).metodos.find((m) => m.tipo === "transferencia").id;
  for (const [n, x] of [["fecha", { fecha: hoy(1) }], ["medio", { metodo: banco }]]) await t.test("cambia " + n + " con la misma operación", async () => { const a = randomUUID(), id = await solicita(a), r = await reporta(a, id), ref = await visto(id), c = lenta(sqlReporta(a, r, x)); await espera(500); const y = await tarda(() => decide(ref, "aprobar", { importe: "7.50" })); await c; A.equal(y.st, 409, y.mensaje); A.equal((await estado(a)).acceso, "lectura"); });
});
test("carrera real: si la aprobación entra primero, el cambio del cliente ya no se guarda", async () => {
  const a = randomUUID(), id = await solicita(a), r = await reporta(a, id), ref = await visto(id), c = lenta(sqlAprueba(ref)); await espera(500); const y = await tarda(() => pide("POST", "/reportar", a, { ...r, fecha: hoy(1) })); await c; A.equal(y.st, 422); A.match(y.mensaje, /ya se resolvió/); const s = (await ver(a)).solicitudes[0]; A.equal(s.estado, "aprobado"); A.equal(s.fecha_pago, r.fecha);
});
test("dos aprobaciones simultáneas: un solo periodo, un mes y una sola entrada de auditoría", async () => {
  const cuenta = (id) => psql(`select (select count(*) from saas.license_periods where solicitud_id='${id}')||'|'||(select sum(meses) from saas.license_periods where solicitud_id='${id}')||'|'||(select count(*) from saas.audit_log where solicitud_id='${id}' and accion='pago_aprobado')`);
  const a = randomUUID(), ia = await solicita(a); await reporta(a, ia); const ra = await visto(ia), c = lenta(sqlAprueba(ra)); await espera(500); const y = await tarda(() => decide(ra, "aprobar", { importe: "7.50" })); await c; A.equal(y.st, 422); A.match(y.mensaje, /ya se resolvió/); A.equal(cuenta(ia), "1|1|1");
  const b = randomUUID(), ib = await solicita(b); await reporta(b, ib); const rb = await visto(ib), z = await Promise.all(Array.from({ length: 8 }, () => decide(rb, "aprobar", { importe: "7.50" }))); A.deepEqual(z.map((q) => q.st).sort(), [200, ...Array(7).fill(422)]); A.equal(cuenta(ib), "1|1|1");
  A.throws(() => psql(`insert into saas.license_periods select * from saas.license_periods where solicitud_id='${ib}'`), /duplicate key/, "la base tampoco admite un segundo periodo de la misma solicitud");
});
test("una operación no sirve dos veces, y el panel avisa si se repite", async () => {
  const [a, b, c] = [1, 2, 3].map(() => randomUUID()), ia = await solicita(a), r = await reporta(a, ia), ib = await solicita(b); await reporta(b, ib, { operacion: r.operacion }); const ic = await solicita(c); await reporta(c, ic, { operacion: r.operacion, fecha: hoy(1) });
  A.ok((await panel()).revision.filter((s) => [ia, ib, ic].includes(s.id)).every((s) => s.repetida)); const x = await Promise.all([aprueba(ia, r.operacion, "7.5"), aprueba(ib, r.operacion, "7.5")]); A.deepEqual(x.map((y) => y.st).sort(), [200, 422]); A.ok(x.some((y) => /ya se usó/.test(y.mensaje)));
});
test("dos aprobaciones a la vez crean un solo periodo; dos solicitudes a la vez, una sola", async () => {
  const a = randomUUID(), pl = (await planes(a)).mensual.id, s = await Promise.all([1, 2, 3].map(() => pide("POST", "/solicitar", a, { plan: pl }))); A.equal(new Set(s.map((x) => x.id)).size, 1); const r = await reporta(a, s[0].id);
  const x = await Promise.all([1, 2, 3].map(() => aprueba(s[0].id, r.operacion, "7.5"))); A.deepEqual(x.map((y) => y.st).sort(), [200, 422, 422]); A.equal(psql(`select count(*) from saas.license_periods where solicitud_id='${s[0].id}'`), "1");
});
test("rechazar: motivo obligatorio y visible, sin acceso, y se puede volver a intentar", async () => {
  const a = randomUUID(), id = await solicita(a); await reporta(a, id); await no(/motivo/, "POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "rechazar" }); await bien("POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "rechazar", motivo: "No llegó el dinero" });
  const s = (await ver(a)).solicitudes[0]; A.equal(s.estado, "rechazado"); A.equal(s.motivo, "No llegó el dinero"); A.equal((await estado(a)).acceso, "lectura"); await no(/ya se resolvió/, "POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "aprobar", operacion: s.operacion, importe: "7.5" }); await paga(a); A.equal((await estado(a)).estado, "active");
});
test("renovar antes de vencer suma al final; el día 31 no pierde días; vencido empieza hoy", async () => {
  const a = randomUUID(); await paga(a); psql(`update saas.license_periods set ancla='2035-01-31 15:00Z', desde='2035-01-31 15:00Z', hasta='2035-02-28 15:00Z' where account_id=saas.cuenta('${ISS}','${a}')`); await paga(a); A.equal(new Date((await estado(a)).periodo_fin * 1000).toISOString(), "2035-03-31T15:00:00.000Z"); await paga(a, "anual"); A.equal(new Date((await estado(a)).periodo_fin * 1000).toISOString(), "2036-03-31T15:00:00.000Z");
  const b = randomUUID(); await paga(b); mueve(b, 40); let e = await estado(b); A.equal(e.estado, "expired"); A.equal(e.acceso, "lectura"); A.equal((await panel()).clientes.find((c) => c.correo.startsWith(b.slice(0, 8))).estado, "expired"); await paga(b); e = await estado(b); A.equal(e.estado, "active"); A.ok(e.periodo_fin * 1000 > Date.now() + 27 * 864e5);
});
test("gracia configurable: conserva el acceso y el comprobante nunca la supera", async () => {
  const a = randomUUID(); await paga(a); psql(`update saas.license_periods set ancla=now()-interval '2 months', desde=now()-interval '1 month', hasta=now()-interval '1 day' where account_id=saas.cuenta('${ISS}','${a}')`); A.equal((await estado(a)).estado, "expired");
  await no(/0 y 60/, "POST", "/admin-gracia", DUENO, { dias: 61 }); await bien("POST", "/admin-gracia", DUENO, { dias: 2 }); const e = await estado(a); A.equal(e.estado, "past_due"); A.equal(e.acceso, "total"); A.ok(e.exp <= Date.now() / 1000 + 86400 + 5); await bien("POST", "/admin-gracia", DUENO, { dias: 0 });
});
test("cancelar conserva lo pagado; desistir cierra la solicitud; anular quita el periodo", async () => {
  const a = randomUUID(); await no(/vigente/, "POST", "/cancelar", a, {}); const p1 = await paga(a); await bien("POST", "/cancelar", a, {}); let e = await estado(a); A.equal(e.estado, "canceled"); A.equal(e.acceso, "total"); A.equal(e.cancela_al_cierre, true); const p2 = await paga(a); A.equal((await estado(a)).estado, "active");
  await no(/renovación más reciente/, "POST", "/admin-decidir", DUENO, { ...(await visto(p1)), accion: "anular", motivo: "x" }); await no(/motivo/, "POST", "/admin-decidir", DUENO, { ...(await visto(p2)), accion: "anular" }); for (const id of [p2, p1]) await bien("POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "anular", motivo: "Pago devuelto" }); A.equal((await estado(a)).acceso, "lectura"); A.equal((await ver(a)).solicitudes[0].estado, "anulado");
  const s = await solicita(a); await no(/Ciérrala antes/, "POST", "/solicitar", a, { plan: (await planes(a)).anual.id }); await bien("POST", "/desistir", a, { id: s }); await no(/ya se resolvió/, "POST", "/desistir", a, { id: s }); await solicita(a, "anual");
});
test("cambiar precio o medio no altera lo que el cliente ya aceptó", async () => {
  const a = randomUUID(), viejo = (await planes(a)).mensual.id, id = await solicita(a), r = await reporta(a, id), m = (await panel()).metodos.find((x) => x.tipo === "yape");
  await bien("POST", "/admin-plan", DUENO, { periodo: "mensual", moneda: "PEN", importe: "9" }); await bien("POST", "/admin-metodo", DUENO, { id: m.id, tipo: "yape", titular: "OTRO TITULAR", numero: "900000002" }); await no(/ya cambió/, "POST", "/admin-metodo", DUENO, { id: m.id, activo: false });
  A.equal(+(await ver(a)).solicitudes[0].importe, 7.5); await no(/no coincide/, "POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "aprobar", operacion: r.operacion, importe: "9" }); A.equal((await aprueba(id, r.operacion, "7.5")).st, 200); A.equal((await pide("POST", "/solicitar", randomUUID(), { plan: viejo })).st, 404);
  A.equal(psql(`select tipo||numero from saas.payment_methods where id='${r.metodo}'`).length > 0, true); await bien("POST", "/admin-plan", DUENO, { periodo: "mensual", moneda: "PEN", importe: precio.mensual });
});
test("propietario: acceso permanente, no compra, y guarda con la regla del servidor puesta", async () => {
  const e = await estado(DUENO); A.equal(e.dueno, true); A.equal(e.acceso, "total"); A.equal(e.periodo_fin, undefined); A.equal((await pide("POST", "/solicitar", DUENO, { plan: (await planes()).mensual.id })).st, 409); como("authenticated", DUENO, `insert into public.caja_datos values ('${DUENO}','{}',1)`); A.ok(!(await panel()).clientes.some((c) => c.correo === null));
});
test("auditoría: cada decisión queda con quién, qué y cuánto, y nadie la edita", async () => {
  const a = randomUUID(), id = await paga(a); await bien("POST", "/admin-decidir", DUENO, { ...(await visto(id)), accion: "anular", motivo: "Prueba" });
  A.equal(psql(`select string_agg(accion || '|' || split_part(actor,':',1), ',' order by id) from saas.audit_log where solicitud_id='${id}'`), "pago_solicitado|cliente,pago_reportado|cliente,pago_aprobado|propietario,pago_anulado|propietario"); A.match(psql(`select actor||detalle from saas.audit_log where solicitud_id='${id}' and accion='pago_aprobado'`), new RegExp(`${DUENO}PEN 7.50 · op OP\\d+ · .* · versión 2 · hasta `));
  A.equal(psql("select count(*) from saas.payment_requests r where estado in ('aprobado','anulado') and not exists (select 1 from saas.audit_log l where l.solicitud_id=r.id and l.accion='pago_aprobado')"), "0"); for (const q of ["update saas.audit_log set actor='x'", "delete from saas.audit_log", "truncate saas.audit_log"]) A.throws(() => psql(q), /auditoría no se modifica/);
});
test("sin pasarela: no hay checkout ni webhook; límite de intentos; los registros no llevan datos", async () => {
  const a = randomUUID(); A.equal((await pide("POST", "/checkout", a, { plan: (await planes(a)).mensual.id })).st, 404); A.equal((await pide("POST", "/webhook?data.id=1&type=payment", a, {})).st, 404);
  for (let i = 0; i < 5; i++) await bien("POST", "/desistir", a, { id: await solicita(a) }); A.equal((await pide("POST", "/solicitar", a, { plan: (await planes(a)).mensual.id })).st, 429); A.deepEqual(logs, []);
});
test("adaptador: otra pasarela entra con el contrato, sin tocar el servicio", async () => {
  A.throws(() => pasarela("culqi", () => ""), /desconocida/); A.throws(() => pasarela("constructor", () => ""), /desconocida/); const a = randomUUID(), S = {}, P = {}, rpc = async (n, x) => { const r = await psqlA(`set role service_role; select to_jsonb(public.${n}(${Object.entries(x).map(([k, v]) => k + " => " + lit(v)).join(", ")}))`); return r && r !== '""' ? JSON.parse(r) : null; };
  const otra = { nombre: "pasarela_x", crear: async (s) => ({ url: "https://x.test/pagar", suscripcion: (S[s.id] = { id: "x" + s.id, ref: s.id, estado: "pending", importe: s.importe, moneda: s.moneda, proxima: null }) }), suscripcion: async (i) => S[i.slice(1)], cancelar: async (i) => Object.assign(S[i.slice(1)], { estado: "cancelled" }), cobro: async (i) => P[i].c, pago: async (i) => P[i].p, aviso: async ({ headers, cuerpo }) => { if (headers.get("firma") !== "ok") throw Object.assign(new Error(), { status: 401 }); return { clase: cuerpo.clase, id: cuerpo.id, evento: cuerpo.id + cuerpo.clase }; } };
  const s2 = servicio({ rpc, usuario: validador([{ iss: ISS, apikey: "k", productos: ["caja"] }], red), pasarela: otra, llave: null, horas: 72, retorno: { caja: "https://x" }, registrar() {} }), va = async (r, b, h) => { const x = await s2(new Request("https://s.prueba/saas" + r, { method: "POST", headers: { authorization: "Bearer x." + btoa(JSON.stringify({ iss: ISS, sub: a })) + ".ok", ...h }, body: JSON.stringify(b) })); return { st: x.status, ...(await x.json()) }; };
  A.equal((await va("/checkout", { producto: "caja", plan: (await planes(a)).anual.id })).url, "https://x.test/pagar"); const s = Object.values(S)[0], t = new Date().toISOString(); s.estado = "authorized"; P.p1 = { c: { suscripcion: s.id, pago: "p1" }, p: { id: "p1", estado: "approved", importe: s.importe, moneda: s.moneda, pagado: t, actualizado: t } };
  A.equal((await va("/webhook", { clase: "cobro", id: "p1" })).st, 401); A.equal((await estado(a)).acceso, "lectura"); A.equal((await va("/webhook", { clase: "cobro", id: "p1" }, { firma: "ok" })).st, 200); const e = await estado(a); A.equal(e.estado, "active"); A.equal(e.manual, undefined); A.equal((await pide("POST", "/solicitar", a, { plan: (await planes(a)).mensual.id })).st, 409, "con pago automático vivo no se pide uno manual"); A.equal(psql(`select proveedor from saas.subscriptions where external_id='${s.id}'`), "pasarela_x");
});
