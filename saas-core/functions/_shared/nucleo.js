// Lógica del servicio de licencias. Sin dependencias: corre en Deno (index.ts) y en Node (pruebas).
// No conoce ninguna pasarela: los pagos manuales están en manual.js y los adaptadores en pasarelas.js.
import { manual } from "./manual.js";
import { Falla } from "./falla.js";
const enc = new TextEncoder(), b64 = (x) => btoa(String.fromCharCode(...(typeof x === "string" ? enc.encode(x) : new Uint8Array(x)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const PRODUCTOS = ["caja", "foco", "rr", "comando", "gym"];

export async function firmar(llave, claims) {
  const k = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: llave.x, y: llave.y, d: llave.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const a = b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid: llave.kid })) + "." + b64(JSON.stringify(claims));
  return a + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(a)));
}

// dep: { rpc(nombre, args), usuario(token) → {iss, sub, correo, productos}, pasarela | null, llave, horas, retorno, registrar(codigo) }
export function servicio(dep) {
  const ahora = () => Math.floor(Date.now() / 1000), P = dep.pasarela, M = manual(dep);
  const producto = (x) => { if (!PRODUCTOS.includes(x)) throw new Falla(400, "Producto desconocido"); return x; };
  const aplicarSus = (s) => dep.rpc("saas_aplicar_suscripcion", { p_proveedor: P.nombre, p_id: s.id, p_ref: s.ref, p_estado: s.estado, p_importe: s.importe, p_moneda: s.moneda, p_proxima: s.proxima });
  const aplicarPago = (y, sus) => dep.rpc("saas_aplicar_pago", { p_proveedor: P.nombre, p_id: y.id, p_suscripcion: sus, p_estado: y.estado, p_importe: y.importe, p_moneda: y.moneda, p_pagado: y.pagado, p_actualizado: y.actualizado });
  const ERR = { P0403: [403, "Tu cuenta está suspendida."], P0404: [404, "Ese plan ya no está disponible."], P0409: [409, "Ya tienes un plan activo."], P0412: [409, "El cliente cambió los datos mientras los revisabas. No se guardó tu decisión. Actualiza la solicitud y revísala otra vez."], P0425: [409, "Ya hay una compra en curso. Espera unos segundos."], P0429: [429, "Demasiados intentos. Prueba en una hora."], P0430: [403, "Solo el propietario puede hacer esto."] };

  async function licencia(u, prod) {
    const l = (await dep.rpc("saas_licencia", { p_iss: u.iss, p_sub: u.sub, p_producto: prod })) || { estado: "incomplete", acceso: "lectura" };
    const t = ahora(), fin = l.acceso !== "total" || l.dueno || l.libre ? Infinity : l.estado === "past_due" ? l.gracia_fin : l.estado === "trialing" ? l.prueba_fin : Math.max(l.periodo_fin, l.cancela_al_cierre ? 0 : l.gracia_fin || 0);
    const c = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== null && v !== false));
    return { comprobante: await firmar(dep.llave, { ...c, iss: "saas-core", aud: prod, sub: u.sub, iat: t, exp: Math.min(t + dep.horas * 3600, fin) }) };
  }
  const mia = (a) => { if (a.proveedor !== P.nombre) throw new Falla(409, "Tienes una suscripción en otro medio de pago. Escríbenos para cerrarla."); return a; };
  async function comprar(u, prod, plan) {
    if (!/^[0-9a-f-]{36}$/.test(plan || "")) throw new Falla(400, "Plan inválido");
    if (!u.correo) throw new Falla(400, "Tu cuenta necesita un correo para comprar.");
    // nunca dos suscripciones cobrables: se consulta cada una y se cierra antes de abrir otra
    for (const a of await dep.rpc("saas_abiertas", { p_iss: u.iss, p_sub: u.sub, p_producto: prod })) {
      if (!["incomplete", "expired", "suspended"].includes(a.estado)) continue;   // vigente: lo rechaza saas_iniciar
      mia(a);
      const x = await P.suscripcion(a.id);
      if (a.estado === "incomplete" && x.estado === "authorized") { await aplicarSus(x); throw new Falla(409, "Ya autorizaste un pago y se está confirmando."); }
      if (x.estado !== "cancelled") await P.cancelar(a.id);
      await aplicarSus(await P.suscripcion(a.id));
    }
    const s = await dep.rpc("saas_iniciar", { p_iss: u.iss, p_sub: u.sub, p_producto: prod, p_plan: plan, p_proveedor: P.nombre });
    const r = await P.crear(s, { correo: u.correo, titulo: `${prod.toUpperCase()} · plan ${s.periodo}`, retorno: dep.retorno[prod] });
    await aplicarSus(r.suscripcion); return { url: r.url };
  }
  async function cancelar(u, prod) {
    const v = await dep.rpc("saas_licencia", { p_iss: u.iss, p_sub: u.sub, p_producto: prod }); if (!P || (v && v.manual)) return M.noRenovar(u, prod);
    const l = await dep.rpc("saas_abiertas", { p_iss: u.iss, p_sub: u.sub, p_producto: prod }); if (!l.length) throw new Falla(404, "No tienes una suscripción que cancelar.");
    for (const { id } of l.map(mia)) { await P.cancelar(id); await aplicarSus(await P.suscripcion(id)); }   // todas: que no quede ninguna cobrando
    return { ok: true };
  }
  // El aviso solo dice "mira este recurso". Lo que vale es lo que responde la pasarela al consultarla.
  async function aviso(pedido) {
    const a = await P.aviso(pedido); if (!a) return { ok: true, ignorado: true };   // el adaptador exige la firma (401 si no cuadra)
    if (!(await dep.rpc("saas_evento", { p_proveedor: P.nombre, p_id: a.evento, p_tipo: a.clase }))) return { ok: true, repetido: true };
    const fin = (e) => dep.rpc("saas_evento_fin", { p_proveedor: P.nombre, p_id: a.evento, p_estado: e });
    try {
      let hecho = false;
      if (a.clase === "suscripcion") hecho = await aplicarSus(await P.suscripcion(a.id));
      else if (a.clase === "cobro") {
        const c = await P.cobro(a.id); await aplicarSus(await P.suscripcion(c.suscripcion));   // puede llegar antes que el aviso de la suscripción
        hecho = c.pago ? await aplicarPago(await P.pago(c.pago), c.suscripcion) : false;
      } else if (a.clase === "pago") hecho = await aplicarPago(await P.pago(a.id), null);
      await fin(hecho ? "procesado" : "ignorado"); return { ok: true };
    } catch (e) { await fin("error").catch(() => {}); throw e; }   // 5xx: la pasarela reintenta
  }

  return async function atender(req) {
    const u = new URL(req.url), ruta = req.method + " /" + u.pathname.split("/").filter(Boolean).pop();
    const J = (st, b) => new Response(JSON.stringify(b), { status: st, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    try {
      const cuerpo = req.method === "POST" ? (await req.json().catch(() => null)) || {} : {};
      if (dep.rutas === "usuario" ? ruta === "POST /webhook" : dep.rutas === "webhook" && ruta !== "POST /webhook") throw new Falla(404, "No existe");
      if (!P && ["POST /webhook", "POST /checkout"].includes(ruta)) throw new Falla(404, "No hay pago automático");
      if (ruta === "POST /webhook") return J(200, await aviso({ url: u, headers: req.headers, cuerpo }));
      if (!["GET /licencia", "GET /planes", "POST /checkout", "POST /cancelar"].includes(ruta) && !M.rutas[ruta]) throw new Falla(404, "No existe");
      const quien = await dep.usuario((req.headers.get("authorization") || "").replace(/^Bearer /i, "")); if (!quien) throw new Falla(401, "Vuelve a entrar.");
      const prod = producto(req.method === "GET" ? u.searchParams.get("producto") : cuerpo.producto);
      if (!quien.productos.includes(prod)) throw new Falla(403, "Esa cuenta no corresponde a este producto.");
      if (ruta === "GET /licencia") return J(200, await licencia(quien, prod));
      if (ruta === "GET /planes") return J(200, { cobro: P ? "pasarela" : "manual", planes: await dep.rpc("saas_planes", { p_producto: prod }) });
      if (M.rutas[ruta]) return J(200, await M.rutas[ruta](quien, prod, cuerpo));
      if (ruta === "POST /checkout") return J(200, await comprar(quien, prod, cuerpo.plan));
      return J(200, await cancelar(quien, prod));
    } catch (e) {
      // P0422: regla de negocio; su texto se escribió para mostrarse
      const [st, m] = e.code === "P0422" ? [422, e.mensaje || "Revisa los datos."] : ERR[e.code] || [e.status || 500, e instanceof Falla ? e.message : "No se pudo completar. Inténtalo otra vez."];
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
export { Falla };
