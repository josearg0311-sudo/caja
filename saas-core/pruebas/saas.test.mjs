// PGURL=postgres://…/base_vacia node --test saas-core/pruebas/saas.test.mjs     Mercado Pago y Auth simulados; Postgres real.
import { test, before } from "node:test"; import A from "node:assert/strict"; import { execFileSync } from "node:child_process"; import { createHmac, webcrypto as wc, randomUUID } from "node:crypto"; import { createRequire } from "node:module";
import { servicio, validador } from "../functions/_shared/nucleo.js"; import { mercadoPago, firmaMP } from "../functions/_shared/pasarelas.js";
const lic = createRequire(import.meta.url)("../../licencia.js"), D = new URL("..", import.meta.url).pathname, ISS = "https://auth.prueba/auth/v1", RR = "https://rr.prueba/auth/v1", SEC = "secreto-de-prueba";
const psql = (q, ...x) => { try { return execFileSync("psql", [process.env.PGURL, "-XqtA", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", ...x, ...(q ? ["-c", q] : [])], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); } catch (e) { throw Object.assign(new Error(e.stderr), { code: (/ERROR:\s+(\w{5}):/.exec(e.stderr) || [])[1] }); } };
const lit = (v) => (v === null || v === undefined ? "null" : "'" + String(v).replace(/'/g, "''") + "'");
const como = (rol, sub, q) => psql(`begin; set local role ${rol}; set local request.jwt.claims = '${JSON.stringify({ iss: ISS, sub, role: rol })}'; ${q}; commit`);
const mp = { sus: {}, pagos: {}, cobros: {}, n: 0 };   // estado de la pasarela falsa
const red = async (url, o) => {
  const u = new URL(url), [, a, b, c] = u.pathname.split("/"), R = (s, j) => new Response(JSON.stringify(j), { status: s });
  if (u.host.endsWith(".prueba")) { const t = o.headers.Authorization.slice(7).split("."); return t[2] === "ok" ? R(200, { id: JSON.parse(atob(t[1])).sub, email: "x@prueba.pe" }) : R(401, {}); }
  if (mp.caida) return R(500, {});
  if (o.method === "POST") { const x = { ...JSON.parse(o.body), id: "sus" + ++mp.n }; mp.sus[x.id] = x; return R(201, { ...x, init_point: "https://www.mercadopago.com.pe/x?id=" + x.id }); }
  if (o.method === "PUT") { Object.assign(mp.sus[b], JSON.parse(o.body)); return R(200, mp.sus[b]); }
  const x = a === "preapproval" ? mp.sus[b] : a === "authorized_payments" ? mp.cobros[b] : mp.pagos[c]; return x ? R(200, x) : R(404, {});
};
const tok = (sub, iss = ISS, ok = "ok") => "x." + btoa(JSON.stringify({ iss, sub })) + "." + ok;
let at, pub, plan, anual, logs = [];
const pide = async (m, r, sub, b, t) => { const x = await at(new Request("https://s.prueba/saas" + r, { method: m, headers: { authorization: "Bearer " + (t || tok(sub)) }, body: b && JSON.stringify(b) })); return { st: x.status, ...(await x.json()) }; };
const estado = async (sub, prod = "caja") => { const r = await pide("GET", "/licencia?producto=" + prod, sub, null, tok(sub, prod === "rr" ? RR : ISS)); return prod === "caja" ? lic.verificar(r.comprobante, [pub], { uid: sub }) : JSON.parse(atob(r.comprobante.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); };
const avisa = async (tipo, id, { rq = randomUUID(), firma, ts = "1" } = {}) => { const v1 = firma || createHmac("sha256", SEC).update(`id:${id.toLowerCase()};request-id:${rq};ts:${ts};`).digest("hex"); return (await at(new Request(`https://s.prueba/saas/webhook?data.id=${id}&type=${tipo}`, { method: "POST", headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": rq }, body: JSON.stringify({ id: randomUUID() }) }))).status; };
const compra = async (sub, p = plan) => { const r = await pide("POST", "/checkout", sub, { producto: "caja", plan: p }); A.equal(r.st, 200, r.mensaje); return new URL(r.url).searchParams.get("id"); };
const paga = async (sus, o = {}) => { const id = String(1000 + ++mp.n), t = new Date(Date.now() - (o.dias || 0) * 864e5).toISOString(); mp.sus[sus].status = "authorized"; mp.pagos[id] = { id, status: "approved", transaction_amount: mp.sus[sus].auto_recurring.transaction_amount, currency_id: "PEN", date_approved: t, date_last_updated: t, ...o.pago }; mp.cobros["c" + id] = { preapproval_id: sus, payment: { id } }; A.equal(await avisa("subscription_authorized_payment", "c" + id), 200); return id; };

before(async () => {
  psql(null, "-f", D + "pruebas/preparar.sql"); psql(null, "-f", D + "sql/001_base.sql"); psql(null, "-f", D + "sql/001_base.down.sql"); psql(null, "-f", D + "sql/001_base.sql"); A.throws(() => psql(null, "-f", D + "sql/002_caja_exige_plan.sql"), /Falta 004/); for (const f of ["003_pagos_manuales", "004_transicion", "002_caja_exige_plan"]) psql(null, "-f", `${D}sql/${f}.sql`); psql("update saas.launches set anunciado = now() - interval '61 days', fin = now() - interval '1 day'");
  psql("update saas.products set gracia_dias = 5"); [plan, anual] = psql("insert into saas.plans (product_key, periodo, moneda, importe, prueba_dias, activo) values ('caja','mensual','PEN',1,0,true),('caja','anual','PEN',10,7,true) returning id").split("\n");
  const k = await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), j = await wc.subtle.exportKey("jwk", k.privateKey); pub = { kid: "k1", x: j.x, y: j.y };
  const rpc = async (n, a) => { const r = psql(`set role service_role; select to_jsonb(public.${n}(${Object.entries(a).map(([x, v]) => x + " => " + lit(v)).join(", ")}))`); return r ? JSON.parse(r) : null; };
  at = servicio({ rpc, usuario: validador([{ iss: ISS, apikey: "k", productos: ["caja", "foco", "gym", "comando"] }, { iss: RR, apikey: "k", productos: ["rr"] }], red), pasarela: mercadoPago({ token: "t", secreto: SEC, fetch: red }), llave: { ...j, kid: "k1" }, horas: 72, retorno: { caja: "https://x/caja/?a=plan&pago=ok" }, registrar: (m) => logs.push(m) });
});

test("comprar sin confirmar no activa; pagar sí; solo CAJA y solo esa persona", async () => {
  const a = randomUUID(), b = randomUUID(), s = await compra(a); A.equal((await estado(a)).acceso, "lectura"); mp.sus[s].status = "authorized"; await avisa("subscription_preapproval", s); A.equal((await estado(a)).estado, "incomplete");
  await paga(s); const e = await estado(a); A.equal(e.estado, "active"); A.equal(e.acceso, "total"); A.equal((await estado(a, "foco")).acceso, "lectura"); A.equal((await estado(b)).acceso, "lectura");
  A.equal((await pide("POST", "/checkout", a, { producto: "caja", plan })).st, 409);
});
test("avisos repetidos y fuera de orden no cambian el resultado", async () => {
  const a = randomUUID(), s = await compra(a), p = await paga(s), f = (await estado(a)).periodo_fin; for (let i = 0; i < 3; i++) await avisa("subscription_authorized_payment", "c" + p, i ? { rq: "igual" } : {}); await avisa("payment", p); await avisa("subscription_preapproval", s);
  A.equal((await estado(a)).periodo_fin, f); A.equal(psql(`select count(*) from saas.payments where external_id = '${p}'`), "1");
});
test("firma falsa 401; pasarela caída 5xx y el reintento funciona", async () => {
  const a = randomUUID(), s = await compra(a), rq = randomUUID(); mp.sus[s].status = "authorized"; A.equal(await avisa("subscription_preapproval", s, { firma: "0".repeat(64) }), 401);
  mp.caida = true; A.equal(await avisa("subscription_preapproval", s, { rq }), 502); mp.caida = false; A.equal(await avisa("subscription_preapproval", s, { rq }), 200); A.equal(psql(`select estado_proveedor from saas.subscriptions where external_id='${s}'`), "authorized");
});
test("rechazo, gracia, vencimiento y renovación", async () => {
  const a = randomUUID(), s = await compra(a); await paga(s, { pago: { status: "rejected", date_approved: null } }); A.equal((await estado(a)).estado, "incomplete");
  const p = await paga(s, { dias: 33 }); A.equal((await estado(a)).estado, "past_due"); A.equal((await estado(a)).acceso, "total"); psql(`update saas.payments set pagado = pagado - interval '10 days' where external_id='${p}'`); A.equal((await estado(a)).estado, "expired"); await paga(s); A.equal((await estado(a)).estado, "active");
});
test("cancelar conserva el acceso pagado y un aviso viejo no la revive", async () => {
  const a = randomUUID(), s = await compra(a); await paga(s); A.equal((await pide("POST", "/cancelar", a, { producto: "caja" })).st, 200); let e = await estado(a); A.equal(e.estado, "canceled"); A.equal(e.acceso, "total"); A.equal(e.cancela_al_cierre, true);
  mp.sus[s].status = "authorized"; await avisa("subscription_preapproval", s); A.equal((await estado(a)).estado, "canceled"); psql(`update saas.payments set pagado = now() - interval '2 months' where subscription_id=(select id from saas.subscriptions where external_id='${s}')`); A.equal((await estado(a)).estado, "expired"); await paga(await compra(a)); A.equal((await estado(a)).estado, "active");
});
test("devolución suspende; importe distinto no activa", async () => {
  const a = randomUUID(), s = await compra(a), p = await paga(s); Object.assign(mp.pagos[p], { status: "refunded", date_last_updated: new Date(Date.now() + 1000).toISOString() }); await avisa("payment", p); A.equal((await estado(a)).estado, "suspended");
  const b = randomUUID(); await paga(await compra(b), { pago: { transaction_amount: 0.01 } }); A.equal((await estado(b)).acceso, "lectura");
});
test("prueba gratis: una sola vez, y el comprobante no dura más que ella", async () => {
  const a = randomUUID(), s = await compra(a, anual); mp.sus[s].status = "authorized"; await avisa("subscription_preapproval", s); const e = await estado(a); A.equal(e.estado, "trialing"); psql(`update saas.subscriptions set prueba_fin = now() + interval '1 hour' where external_id='${s}'`); A.ok((await estado(a)).exp <= Date.now() / 1000 + 3601);
  await pide("POST", "/cancelar", a, { producto: "caja" }); const s2 = await compra(a, anual); A.equal(mp.sus[s2].auto_recurring.free_trial, undefined);
});
test("propietario con sus dos emisores (CAJA/FOCO/GYM/COMANDO y R&R), sin cruces", async () => {
  const a = randomUUID(), r = randomUUID(); psql(`select saas.dar_acceso_propietario('${ISS}','${a}',array['caja','foco','gym','comando'],'prueba')`); psql(`select saas.dar_acceso_propietario('${RR}','${r}',array['rr'],'prueba')`);
  for (const [s, p] of [[a, "caja"], [a, "foco"], [a, "gym"], [a, "comando"], [r, "rr"]]) { const e = await estado(s, p); A.equal(e.dueno, true, p); A.equal(e.acceso, "total"); A.equal(e.aud, p); }
  A.equal((await pide("GET", "/licencia?producto=rr", a)).st, 403); A.equal((await pide("GET", "/licencia?producto=caja", r, null, tok(r, RR))).st, 403);
  A.notEqual((await estado(a, "rr")).dueno, true, "el mismo id en otro emisor no hereda el acceso"); A.notEqual((await estado(r)).dueno, true);
  psql(`select saas.dar_acceso_propietario('${RR}','${r}',array['rr'],'prueba',false)`); A.equal((await estado(r, "rr")).acceso, "lectura");
});
test("R&R: el plan es del estudio y vale para sus miembros; otro estudio no lo ve", async () => {
  const d = randomUUID(), m = randomUUID(), x = randomUUID(); const c = psql(`select saas.dar_acceso_propietario('${RR}','${d}',array['rr'],'prueba')`); psql(`insert into saas.app_identities values ('${RR}','${m}','${c}')`);
  A.equal((await estado(m, "rr")).acceso, "total"); A.equal((await estado(x, "rr")).acceso, "lectura");
});
test("nunca dos suscripciones cobrables; cancelar las cierra todas", async () => {
  const a = randomUUID(), s1 = await compra(a), s2 = await compra(a); A.equal(mp.sus[s1].status, "cancelled"); A.equal(mp.sus[s2].status, "pending");
  mp.sus[s2].status = "authorized"; A.equal((await pide("POST", "/checkout", a, { producto: "caja", plan })).st, 409, "autorizada pero sin aviso todavía");
  await paga(s2); A.equal((await pide("POST", "/cancelar", a, { producto: "caja" })).st, 200); A.ok([s1, s2].every((s) => mp.sus[s].status === "cancelled"));
  const b = randomUUID(), r = await Promise.all([1, 2].map(() => pide("POST", "/checkout", b, { producto: "caja", plan }))); A.ok(r.some((x) => x.st === 200)); A.equal(Object.values(mp.sus).filter((x) => r.some((y) => y.url && y.url.endsWith("=" + x.id)) && x.status !== "cancelled").length, 1);
});
test("firma: igual que el SDK oficial, con y sin request-id; datos alterados no pasan", async () => {
  const h = (m) => createHmac("sha256", SEC).update(m).digest("hex"), f = (o) => firmaMP(SEC, o);
  A.ok(await f({ xSignature: "ts=17,v1=" + h("id:ab1;request-id:r;ts:17;"), xRequestId: "r", dataId: "AB1" })); A.ok(await f({ xSignature: "ts=17,v1=" + h("id:ab1;ts:17;"), dataId: "ab1" }));
  const ok = "ts=17,v1=" + h("id:ab1;request-id:r;ts:17;"); for (const o of [{ xSignature: ok, xRequestId: "r", dataId: "ab2" }, { xSignature: ok, xRequestId: "z", dataId: "ab1" }, { xSignature: ok.replace("17", "18"), xRequestId: "r", dataId: "ab1" }, { xSignature: ok, xRequestId: "r" }, { xSignature: "", xRequestId: "r", dataId: "ab1" }, { xSignature: "ts=17,v1=", xRequestId: "r", dataId: "ab1" }]) A.equal(await f(o), false);
  A.equal(await firmaMP("", { xSignature: ok, xRequestId: "r", dataId: "ab1" }), false);
});
test("propietario: solo por SQL administrativo, auditado; nadie se lo da solo", async () => {
  const a = randomUUID(), q = `saas.dar_acceso_propietario('${ISS}','${a}',array['caja','foco','comando','gym'],'auditado')`;
  for (const r of ["anon", "authenticated", "service_role"]) A.throws(() => como(r, a, "select " + q), /permission denied/); psql("select " + q);
  for (const p of ["caja", "foco", "comando", "gym"]) { const e = await estado(a, p); A.equal(e.dueno, true); A.equal(e.periodo_fin, undefined); } A.equal(psql(`select count(*) from saas.audit_log where accion='propietario_otorgado' and actor='auditado'`), "4");
});
test("la API no llega a tablas ni funciones de cobro", () => {
  for (const r of ["anon", "authenticated"]) { for (const q of ["select * from saas.subscriptions", "insert into saas.grants values (gen_random_uuid(),'caja')", "select public.saas_licencia('a','b','caja')", "select public.saas_planes('caja')"]) A.throws(() => como(r, randomUUID(), q), /permission denied/); } A.throws(() => como("service_role", randomUUID(), "select * from saas.payments"), /permission denied/);
});
test("caja_datos: sin plan 402 pero se lee; con plan escribe; nadie toca lo de otro", async () => {
  const a = randomUUID(), b = randomUUID(); psql(`insert into public.caja_datos values ('${a}','{"x":1}',1)`); A.throws(() => como("authenticated", a, "update public.caja_datos set version=2"), /PT402/); A.equal(como("authenticated", a, "select version from public.caja_datos"), "1");
  await paga(await compra(a)); como("authenticated", a, "update public.caja_datos set version=2"); A.equal(como("authenticated", b, "select count(*) from public.caja_datos"), "0"); await paga(await compra(b)); como("authenticated", b, `update public.caja_datos set version=9 where user_id='${a}'`); A.equal(psql(`select version from public.caja_datos where user_id='${a}'`), "2");
});
test("tokens falsos o de otro emisor 401; límite de intentos; los logs no llevan datos", async () => {
  const a = randomUUID(); A.equal((await pide("GET", "/licencia?producto=caja", a, null, tok(a, ISS, "mal"))).st, 401); A.equal((await pide("GET", "/licencia?producto=caja", a, null, tok(a, "https://malo.test"))).st, 401);
  for (let i = 0; i < 5; i++) await compra(a); A.equal((await pide("POST", "/checkout", a, { producto: "caja", plan })).st, 429); A.ok(!logs.join().includes("prueba.pe"));
});
