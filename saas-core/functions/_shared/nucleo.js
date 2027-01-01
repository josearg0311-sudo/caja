// Lógica del servicio de licencias. Sin dependencias: corre en Deno (index.ts) y en Node (pruebas).
const enc = new TextEncoder(), b64 = (x) => btoa(String.fromCharCode(...(typeof x === "string" ? enc.encode(x) : new Uint8Array(x)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const TIPOS = ["subscription_preapproval", "subscription_authorized_payment", "payment"];
const PRODUCTOS = ["caja", "foco", "rr", "comando", "gym"];
export class Falla extends Error { constructor(status, mensaje) { super(mensaje); this.status = status; } }

export async function firmar(llave, claims) {
  const k = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: llave.x, y: llave.y, d: llave.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const a = b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid: llave.kid })) + "." + b64(JSON.stringify(claims));
  return a + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(a)));
}
// x-signature: "ts=…,v1=…" → HMAC-SHA256 de "id:…;request-id:…;ts:…;" (igual que el SDK oficial: request-id se omite si no llegó)
export async function firmaMP(secreto, { xSignature, xRequestId, dataId }) {
  const p = Object.fromEntries(String(xSignature || "").split(",").map((x) => x.split("=").map((y) => y.trim())));
  if (!secreto || !/^\d+$/.test(p.ts || "") || !/^[0-9a-f]{64}$/.test(p.v1 || "") || !dataId) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", k, Uint8Array.from(p.v1.match(/../g), (h) => parseInt(h, 16)), enc.encode(`id:${String(dataId).toLowerCase()};${xRequestId ? `request-id:${xRequestId};` : ""}ts:${p.ts};`));
}

// adaptador de pasarela: lo único que conoce Mercado Pago
export function mercadoPago({ token, fetch: f = fetch }) {
  const api = async (metodo, ruta, cuerpo, idem) => {
    const r = await f("https://api.mercadopago.com" + ruta, { method: metodo, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(idem ? { "X-Idempotency-Key": idem } : {}) }, body: cuerpo && JSON.stringify(cuerpo) });
    if (!r.ok) throw new Falla(502, "La pasarela respondió " + r.status);
    return r.json();
  };
  const sus = (x) => ({ id: String(x.id), ref: x.external_reference || "", estado: x.status, importe: x.auto_recurring?.transaction_amount, moneda: x.auto_recurring?.currency_id, proxima: x.next_payment_date || null });
  const id = (x) => { if (!/^[A-Za-z0-9_-]{1,64}$/.test(x)) throw new Falla(400, "Identificador inválido"); return x; };
  return {
    nombre: "mercadopago",
    async crear(s, { correo, titulo, retorno }) {
      const x = await api("POST", "/preapproval", { reason: titulo, external_reference: s.id, payer_email: correo, back_url: retorno, status: "pending",
        auto_recurring: { frequency: s.periodo === "anual" ? 12 : 1, frequency_type: "months", transaction_amount: Number(s.importe), currency_id: s.moneda, ...(s.prueba_dias > 0 ? { free_trial: { frequency: s.prueba_dias, frequency_type: "days" } } : {}) } }, s.id);
      return { url: x.init_point, suscripcion: sus(x) };
    },
    suscripcion: async (i) => sus(await api("GET", "/preapproval/" + id(i))),
    cancelar: async (i) => sus(await api("PUT", "/preapproval/" + id(i), { status: "cancelled" })),
    cobro: async (i) => { const x = await api("GET", "/authorized_payments/" + id(i)); return { suscripcion: x.preapproval_id, pago: x.payment?.id ? String(x.payment.id) : null }; },
    pago: async (i) => { const x = await api("GET", "/v1/payments/" + id(i)); return { id: String(x.id), estado: x.status, importe: x.transaction_amount, moneda: x.currency_id, pagado: x.date_approved || null, actualizado: x.date_last_updated || x.date_created }; },
  };
}

// dep: { rpc(nombre, args), usuario(token) → {iss, sub, correo, productos}, pasarela, llave, horas, secretoWebhook, retorno, registrar(codigo) }
export function servicio(dep) {
  const ahora = () => Math.floor(Date.now() / 1000), P = dep.pasarela;
  const producto = (x) => { if (!PRODUCTOS.includes(x)) throw new Falla(400, "Producto desconocido"); return x; };
  const aplicarSus = (s) => dep.rpc("saas_aplicar_suscripcion", { p_proveedor: P.nombre, p_id: s.id, p_ref: s.ref, p_estado: s.estado, p_importe: s.importe, p_moneda: s.moneda, p_proxima: s.proxima });
  const aplicarPago = (y, sus) => dep.rpc("saas_aplicar_pago", { p_proveedor: P.nombre, p_id: y.id, p_suscripcion: sus, p_estado: y.estado, p_importe: y.importe, p_moneda: y.moneda, p_pagado: y.pagado, p_actualizado: y.actualizado });
  const ERR = { P0403: [403, "Tu cuenta está suspendida."], P0404: [404, "Ese plan ya no está disponible."], P0409: [409, "Ya tienes un plan activo."], P0425: [409, "Ya hay una compra en curso. Espera unos segundos."], P0429: [429, "Demasiados intentos. Prueba en una hora."] };

  async function licencia(u, prod) {
    const l = (await dep.rpc("saas_licencia", { p_iss: u.iss, p_sub: u.sub, p_producto: prod })) || { estado: "incomplete", acceso: "lectura" };
    const t = ahora(), fin = l.acceso !== "total" || l.dueno ? Infinity : l.estado === "past_due" ? l.gracia_fin : l.estado === "trialing" ? l.prueba_fin : Math.max(l.periodo_fin, l.cancela_al_cierre ? 0 : l.gracia_fin || 0);
    const c = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== null && v !== false));
    return { comprobante: await firmar(dep.llave, { ...c, iss: "saas-core", aud: prod, sub: u.sub, iat: t, exp: Math.min(t + dep.horas * 3600, fin) }) };
  }
  async function comprar(u, prod, plan) {
    if (!/^[0-9a-f-]{36}$/.test(plan || "")) throw new Falla(400, "Plan inválido");
    if (!u.correo) throw new Falla(400, "Tu cuenta necesita un correo para comprar.");
    // nunca dos suscripciones cobrables: se consulta cada una y se cierra antes de abrir otra
    for (const a of await dep.rpc("saas_abiertas", { p_iss: u.iss, p_sub: u.sub, p_producto: prod })) {
      if (!["incomplete", "expired", "suspended"].includes(a.estado)) continue;   // vigente: lo rechaza saas_iniciar
      const x = await P.suscripcion(a.id);
      if (a.estado === "incomplete" && x.estado === "authorized") { await aplicarSus(x); throw new Falla(409, "Ya autorizaste un pago y se está confirmando."); }
      if (x.estado !== "cancelled") await P.cancelar(a.id);
      await aplicarSus(await P.suscripcion(a.id));
    }
    const s = await dep.rpc("saas_iniciar", { p_iss: u.iss, p_sub: u.sub, p_producto: prod, p_plan: plan });
    const r = await P.crear(s, { correo: u.correo, titulo: `${prod.toUpperCase()} · plan ${s.periodo}`, retorno: dep.retorno[prod] });
    await aplicarSus(r.suscripcion); return { url: r.url };
  }
  async function cancelar(u, prod) {
    const l = await dep.rpc("saas_abiertas", { p_iss: u.iss, p_sub: u.sub, p_producto: prod }); if (!l.length) throw new Falla(404, "No tienes una suscripción que cancelar.");
    for (const { id } of l) { await P.cancelar(id); await aplicarSus(await P.suscripcion(id)); }   // todas: que no quede ninguna cobrando
    return { ok: true };
  }
  // El aviso solo dice "mira este recurso". Lo que vale es lo que responde la pasarela al consultarla.
  async function aviso({ dataId, tipo, xSignature, xRequestId }) {
    if (!(await firmaMP(dep.secretoWebhook, { xSignature, xRequestId, dataId }))) throw new Falla(401, "Firma inválida");
    if (!TIPOS.includes(tipo)) return { ok: true, ignorado: true };
    const ev = [dataId, tipo, xSignature.match(/ts=\s*(\d+)/)[1], xRequestId || ""].join(":");   // solo datos firmados (el tipo, de una lista cerrada)
    if (!(await dep.rpc("saas_evento", { p_proveedor: P.nombre, p_id: ev, p_tipo: String(tipo).slice(0, 60) }))) return { ok: true, repetido: true };
    const fin = (e) => dep.rpc("saas_evento_fin", { p_proveedor: P.nombre, p_id: ev, p_estado: e });
    try {
      let hecho = false;
      if (tipo === "subscription_preapproval") hecho = await aplicarSus(await P.suscripcion(dataId));
      else if (tipo === "subscription_authorized_payment") {
        const c = await P.cobro(dataId); await aplicarSus(await P.suscripcion(c.suscripcion));   // puede llegar antes que el aviso de la suscripción
        hecho = c.pago ? await aplicarPago(await P.pago(c.pago), c.suscripcion) : false;
      } else if (tipo === "payment") hecho = await aplicarPago(await P.pago(dataId), null);
      await fin(hecho ? "procesado" : "ignorado"); return { ok: true };
    } catch (e) { await fin("error").catch(() => {}); throw e; }   // 5xx: la pasarela reintenta
  }

  return async function atender(req) {
    const u = new URL(req.url), ruta = req.method + " /" + u.pathname.split("/").filter(Boolean).pop();
    const J = (st, b) => new Response(JSON.stringify(b), { status: st, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    try {
      const cuerpo = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      if (dep.rutas === "usuario" ? ruta === "POST /webhook" : dep.rutas === "webhook" && ruta !== "POST /webhook") throw new Falla(404, "No existe");
      if (ruta === "POST /webhook") return J(200, await aviso({ dataId: u.searchParams.get("data.id"), tipo: u.searchParams.get("type") || cuerpo.type, xSignature: req.headers.get("x-signature"), xRequestId: req.headers.get("x-request-id") }));
      if (!["GET /licencia", "GET /planes", "POST /checkout", "POST /cancelar"].includes(ruta)) throw new Falla(404, "No existe");
      const quien = await dep.usuario((req.headers.get("authorization") || "").replace(/^Bearer /i, "")); if (!quien) throw new Falla(401, "Vuelve a entrar.");
      const prod = producto(req.method === "GET" ? u.searchParams.get("producto") : cuerpo.producto);
      if (!quien.productos.includes(prod)) throw new Falla(403, "Esa cuenta no corresponde a este producto.");
      if (ruta === "GET /licencia") return J(200, await licencia(quien, prod));
      if (ruta === "GET /planes") return J(200, { planes: await dep.rpc("saas_planes", { p_producto: prod }) });
      if (ruta === "POST /checkout") return J(200, await comprar(quien, prod, cuerpo.plan));
      return J(200, await cancelar(quien, prod));
    } catch (e) {
      const [st, m] = ERR[e.code] || [e.status || 500, e instanceof Falla ? e.message : "No se pudo completar. Inténtalo otra vez."];
      if (st >= 500) dep.registrar(ruta + " " + st + " " + (e.code || e.name));   // sin correos, tokens ni cuerpos
      return J(st, { mensaje: m });
    }
  };
}

// valida el token contra su propio emisor. emisores: [{ iss, apikey, productos }]; cada emisor solo sirve para sus productos
export function validador(emisores, f = fetch) {
  return async (token) => {
    let iss; try { iss = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).iss; } catch { return null; }
    const e = emisores.find((x) => x.iss === iss); if (!e) return null;
    const r = await f(e.iss + "/user", { headers: { Authorization: "Bearer " + token, apikey: e.apikey } });
    if (r.status >= 500 || r.status === 429) throw new Falla(503, "No pudimos comprobar tu sesión.");
    if (!r.ok) return null;
    const j = await r.json(); return j.id ? { iss, sub: j.id, correo: j.email, productos: e.productos || [] } : null;
  };
}
