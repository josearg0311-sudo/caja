// CAJA · adaptador de licencia. Contrato completo en docs/LICENCIA.md.
// Regla: la app nunca decide si alguien tiene plan. Solo acepta un comprobante FIRMADO por el servidor,
// de este usuario, de este producto y sin vencer. Editar localStorage o la respuesta de red no sirve: la firma no cuadra.
(function (raiz, fabrica) { const m = fabrica(); if (typeof module === "object" && module.exports) module.exports = m; else raiz.CajaLicencia = m; })(typeof self !== "undefined" ? self : this, function () {
  const PRODUCTO = "caja", EMISOR = "saas-core", LS = "caja-licencia", LSA = "caja-lanzamiento";
  const ESTADOS = ["trialing", "active", "past_due", "canceled", "expired", "suspended", "incomplete"];
  const bytes = (b64u) => { const s = atob(String(b64u).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
  const json = (b64u) => JSON.parse(new TextDecoder().decode(bytes(b64u)));
  const falla = (code, msg, status = 0) => Object.assign(new Error(msg), { code, status });

  // JWS compacto ES256. `claves` son llaves PÚBLICAS (JWK con kid). Devuelve el contenido o lanza.
  async function verificar(token, claves, { uid, ahora = Date.now() }) {
    const [h, p, f, extra] = String(token || "").split(".");
    if (!h || !p || !f || extra !== undefined) throw falla("formato", "Comprobante mal formado");
    let cab, c; try { cab = json(h); c = json(p); } catch (e) { throw falla("formato", "Comprobante mal formado"); }
    const jwk = cab.alg === "ES256" && (claves || []).find((k) => k.kid === cab.kid);
    if (!jwk) throw falla("firma", "Firma desconocida");
    const k = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, bytes(f), new TextEncoder().encode(h + "." + p)))) throw falla("firma", "La firma no es válida");
    if (c.iss !== EMISOR || c.aud !== PRODUCTO) throw falla("producto", "Este comprobante no es de CAJA");
    if (!uid || c.sub !== uid) throw falla("cuenta", "Este comprobante es de otra cuenta");
    if (!(typeof c.exp === "number" && c.exp * 1000 > ahora)) throw falla("vencido", "El comprobante venció");
    if (!ESTADOS.includes(c.estado) && c.dueno !== true) throw falla("estado", "Estado desconocido");
    return c;
  }

  // cfg.modo  "off": CAJA todavía no cobra, todos usan todo.   "on": manda el servidor.   "mock": solo en localhost.
  // cfg.url   base del servicio de licencias.  cfg.claves: llaves públicas.  cfg.sesion(): {uid, token()} o null.
  function crear(cfg) {
    const local = /^(localhost|127\.0\.0\.1)$/.test(cfg.host || "");
    const modo = cfg.modo === "off" ? "off" : cfg.modo === "mock" && local ? "mock" : "on";   // cualquier otra cosa: se exige servidor
    // Sin cuenta no hay firma posible: solo decide si este equipo puede seguir anotando en sí mismo. La nube la protege el servidor.
    let aviso = null; try { aviso = JSON.parse(cfg.almacen.getItem(LSA) || "null"); } catch (e) {}
    const avisoOk = (a) => !!a && typeof a === "object" && !Array.isArray(a) && "anunciado" in a && (a.anunciado === null || (a.anunciado > 0 && a.fin > a.anunciado));
    async function traeAviso() { if (!cfg.aviso) return; try { const a = await cfg.aviso(); if (avisoOk(a)) { aviso = { anunciado: a.anunciado, fin: a.fin }; cfg.almacen.setItem(LSA, JSON.stringify(aviso)); } } catch (e) {} }
    // null: no corresponde. Antes del anuncio, todos; después, solo equipos que ya usaban CAJA y hasta el final del plazo.
    function sinCuenta() {
      if (cfg.sesion()) return null; const t = Date.now() / 1000, antes = (x) => !!(cfg.deAntes && cfg.deAntes(x));
      if (!avisoOk(aviso)) return antes(null) ? { estado: "active", libre: true, total: true } : null;
      if (aviso.anunciado === null) return { estado: "active", libre: true, total: true };
      return antes(aviso.anunciado) ? { estado: t < aviso.fin ? "active" : "expired", transicion: true, anuncio: aviso.anunciado, periodo_fin: aviso.fin, total: t < aviso.fin } : null;
    }
    let claims = null, error = "", listo = modo !== "on", oyentes = [];
    const avisa = () => oyentes.forEach((f) => { try { f(); } catch (e) {} });
    const lee = () => { try { return cfg.almacen.getItem(LS) || ""; } catch (e) { return ""; } };
    const pon = (t) => { try { t ? cfg.almacen.setItem(LS, t) : cfg.almacen.removeItem(LS); } catch (e) {} };
    async function api(metodo, ruta, cuerpo) {
      const s = cfg.sesion(); if (!s) throw falla("sesion", "Entra con tu correo", 401);
      const tk = await s.token();
      let r; try { r = await fetch(cfg.url + ruta, { method: metodo, cache: "no-store", headers: { Authorization: "Bearer " + tk, ...(cuerpo ? { "Content-Type": "application/json" } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); }
      catch (e) { throw falla("red", "Sin conexión con el servicio de planes"); }
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) throw falla("servicio", (j && j.mensaje) || "El servicio de planes no respondió", r.status);
      return j;
    }
    async function refrescar() {
      if (modo !== "on") return;
      const s = cfg.sesion(); let nuevo = null; error = "";
      if (!s) { pon(""); await traeAviso(); error = "sesion"; }
      else {
        // el comprobante guardado permite abrir sin internet hasta su vencimiento (lo fija el servidor)
        try { nuevo = await verificar(lee(), cfg.claves, { uid: s.uid }); } catch (e) { nuevo = null; }
        if (nuevo && !listo) { claims = nuevo; listo = true; avisa(); }
        try { const j = await api("GET", "/licencia?producto=" + PRODUCTO); nuevo = await verificar(j.comprobante, cfg.claves, { uid: s.uid }); pon(j.comprobante); }
        catch (e) { error = e.code || "error"; if (e.code !== "red" && e.code !== "servicio") nuevo = null; }   // respuesta falsa: no vale ni lo guardado
      }
      claims = nuevo; listo = true; avisa();
    }
    const vigente = () => (claims && claims.exp * 1000 > Date.now() ? claims : null);
    return {
      modo, refrescar,
      on: (f) => oyentes.push(f),
      // lo único que consulta la app antes de guardar algo
      puedeEscribir() { if (modo === "off") return true; if (modo === "mock") return ["active", "trialing", "past_due"].includes(cfg.estado); const l = sinCuenta(); if (l) return l.total; const c = vigente(); return !!c && c.acceso === "total"; },
      ver() {
        if (modo === "off") return { modo, listo: true, estado: null, total: true };
        const c = modo === "mock" ? { estado: cfg.estado, periodo_fin: Math.floor(Date.now() / 1000) + 20 * 86400 } : sinCuenta() || vigente();
        return { modo, listo, error, estado: c ? c.estado : null, dueno: !!(c && c.dueno), plan: c && c.plan, periodo: c && c.periodo, prueba_fin: c && c.prueba_fin, periodo_fin: c && c.periodo_fin, gracia_fin: c && c.gracia_fin, cancela: !!(c && c.cancela_al_cierre), manual: !!(c && c.manual), libre: !!(c && c.libre), transicion: !!(c && c.transicion), anuncio: c && c.anuncio, total: this.puedeEscribir() };
      },
      planes: () => (modo === "on" ? api("GET", "/planes?producto=" + PRODUCTO) : Promise.resolve({ planes: [] })),
      comprar: (plan) => api("POST", "/checkout", { producto: PRODUCTO, plan }),
      cancelar: () => api("POST", "/cancelar", { producto: PRODUCTO }),
      // pagos manuales: registrar un pago no da acceso; lo da la aprobación del propietario, que el servidor firma
      pagos: () => (modo === "on" ? api("GET", "/pagos?producto=" + PRODUCTO) : Promise.resolve({ solicitudes: [], metodos: [] })),
      pagoManual: (accion, datos) => api("POST", "/" + accion, { ...datos, producto: PRODUCTO }),
      // panel del propietario: el permiso lo comprueba el servidor en cada llamada
      lanzamiento: () => api("GET", "/admin-lanzamiento?producto=" + PRODUCTO),
      admin: (accion, datos) => (accion ? api("POST", "/admin-" + accion, { ...datos, producto: PRODUCTO }) : api("GET", "/admin?producto=" + PRODUCTO)),
    };
  }
  return { crear, verificar, ESTADOS, PRODUCTO };
});
