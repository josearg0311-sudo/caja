// Pagos manuales (Yape, Plin, transferencia). No habla con ninguna pasarela ni recibe imágenes.
// El cliente solo REGISTRA su pago. El acceso nace cuando el propietario lo aprueba, y eso lo comprueba la base (saas.owners), no este archivo.
import { Falla } from "./falla.js";
const uuid = (x) => { if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x || "")) throw new Falla(400, "Identificador inválido"); return x; };
const fecha = (x) => { if (!/^\d{4}-\d\d-\d\d$/.test(x || "") || isNaN(Date.parse(x)) || new Date(x).toISOString().slice(0, 10) !== x) throw new Falla(400, "Revisa la fecha del pago."); return x; };
const dinero = (x) => { const t = String(x ?? "").trim(); if (!/^\d{1,8}(\.\d{1,2})?$/.test(t)) throw new Falla(400, "Revisa el importe."); return t; };
const version = (x) => { if (!Number.isInteger(x) || x < 1) throw new Falla(400, "Falta la versión revisada. Actualiza la solicitud."); return x; };
const texto = (x, n) => (x === null || x === undefined ? null : String(x).trim().slice(0, n) || null);

export function manual(dep) {
  const q = (u) => ({ p_iss: u.iss, p_sub: u.sub }), ok = async (p) => { await p; return { ok: true }; };
  return {
    noRenovar: (u, prod) => ok(dep.rpc("saas_no_renovar", { ...q(u), p_producto: prod })),
    rutas: {
      "GET /pagos": (u, prod) => dep.rpc("saas_mis_pagos", { ...q(u), p_producto: prod }),
      "POST /solicitar": (u, prod, c) => dep.rpc("saas_solicitar", { ...q(u), p_producto: prod, p_plan: uuid(c.plan), p_correo: texto(u.correo, 200) }),
      "POST /reportar": (u, prod, c) => ok(dep.rpc("saas_reportar", { ...q(u), p_producto: prod, p_solicitud: uuid(c.id), p_metodo: uuid(c.metodo), p_operacion: texto(c.operacion, 60), p_fecha: fecha(c.fecha) })),
      "POST /desistir": (u, prod, c) => ok(dep.rpc("saas_desistir", { ...q(u), p_producto: prod, p_solicitud: uuid(c.id) })),
      // lanzamiento comercial y transición (sql/004)
      "POST /visto": (u, prod) => ok(dep.rpc("saas_aviso_visto", { ...q(u), p_producto: prod })),
      "POST /reconocer": (u, prod) => ok(dep.rpc("saas_reconocer", { ...q(u), p_producto: prod })),
      "GET /admin-lanzamiento": (u, prod) => dep.rpc("saas_admin_lanzamiento", { ...q(u), p_producto: prod }),
      "POST /admin-anunciar": (u, prod, c) => ok(dep.rpc("saas_admin_anunciar", { ...q(u), p_producto: prod, p_confirma: texto(c.confirma, 20) })),
      "POST /admin-reconocer": (u, prod, c) => ok(dep.rpc("saas_admin_reconocer", { ...q(u), p_producto: prod, p_id: uuid(c.id), p_acepta: c.acepta === true })),
      "GET /admin": (u, prod) => dep.rpc("saas_admin_ver", { ...q(u), p_producto: prod }),
      "POST /admin-plan": (u, prod, c) => ok(dep.rpc("saas_admin_plan", { ...q(u), p_producto: prod, p_periodo: texto(c.periodo, 10), p_moneda: texto(c.moneda, 3), p_importe: c.activo === false ? null : dinero(c.importe), p_activo: c.activo !== false })),
      "POST /admin-metodo": (u, prod, c) => ok(dep.rpc("saas_admin_metodo", { ...q(u), p_producto: prod, p_id: c.id ? uuid(c.id) : null, p_tipo: texto(c.tipo, 20), p_titular: texto(c.titular, 80), p_banco: texto(c.banco, 40), p_numero: texto(c.numero, 40), p_cci: texto(c.cci, 40), p_moneda: texto(c.moneda, 3), p_activo: c.activo !== false })),
      "POST /admin-gracia": (u, prod, c) => { if (!/^\d{1,2}$/.test(String(c.dias))) throw new Falla(400, "Revisa los días."); return ok(dep.rpc("saas_admin_gracia", { ...q(u), p_producto: prod, p_dias: String(c.dias) })); },
      "POST /admin-decidir": (u, prod, c) => ok(dep.rpc("saas_admin_decidir", { ...q(u), p_producto: prod, p_solicitud: uuid(c.id), p_accion: texto(c.accion, 10),
        p_version: version(c.version), p_operacion: texto(c.operacion, 60), p_fecha: c.fecha ? fecha(c.fecha) : null, p_metodo: c.metodo ? uuid(c.metodo) : null,   // lo que el propietario tenía en pantalla
        p_importe: c.accion === "aprobar" ? dinero(c.importe) : null, p_motivo: texto(c.motivo, 200) })),
    },
  };
}
