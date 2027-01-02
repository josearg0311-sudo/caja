// CAJA · panel del propietario (pagos manuales, clientes, precios y medios de pago).
// Este archivo es público y no contiene datos ni permisos: todo lo trae y lo autoriza el servidor, que exige ser el propietario registrado.
window.CajaPropietario = {
  abrir({ caja, vivo, admin, lanzamiento, esc, num, SYM, MEDIO, diaL }) {
    let d = null, z = null, vista = "revision", nota = "", edita = null;
    const EST = { active: "Activo", canceled: "No renovará", past_due: "En gracia", expired: "Vencido", suspended: "Suspendido" }, ESTP = { aprobado: "Aprobado", rechazado: "Rechazado", anulado: "Anulado" };
    const ACC = { pago_solicitado: "Solicitud creada", pago_reportado: "Pago registrado", pago_corregido: "Datos corregidos", pago_desistido: "Solicitud cancelada", pago_aprobado: "Pago aprobado", pago_rechazado: "Pago rechazado", pago_anulado: "Pago anulado", no_renueva: "No renovará", precio_cambiado: "Precio cambiado", plan_retirado: "Plan retirado", medio_agregado: "Medio agregado", medio_cambiado: "Medio cambiado", medio_retirado: "Medio retirado", gracia_cambiada: "Gracia cambiada", lanzamiento_anunciado: "Lanzamiento anunciado", reconocimiento_pedido: "Pidió ser reconocido", reconocimiento_aceptado: "Usuario actual reconocido", reconocimiento_negado: "Reconocimiento negado", propietario_otorgado: "Acceso permanente dado", propietario_retirado: "Acceso permanente retirado", propietario_nombrado: "Propietario nombrado" };
    const f = (k, x) => (x ? `<div class="tk-foot"><span>${esc(k)}</span><b>${esc(x)}</b></div>` : ""), plata = (s) => (SYM[s.moneda] || s.moneda) + " " + num(+s.importe), per = (s) => (s.periodo === "anual" ? "Anual" : "Mensual");
    const campo = (id, et, x = "", o = "") => `<label class="sheet-h4" for="${id}">${et}</label><input class="ed-in" id="${id}" autocomplete="off" value="${esc(x)}" ${o}>`, tk = (x) => `<div class="tk" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">${x}</div>`, nada = (t) => `<p class="sheet-note">${t}</p>`;
    const elige = (id, et, ops, x) => `<label class="sheet-h4" for="${id}">${et}</label><select class="ed-in" id="${id}">${ops.map(([v, t]) => `<option value="${v}"${v === x ? " selected" : ""}>${t}</option>`).join("")}</select>`;
    const V = {
      revision: () => (d.revision.length ? d.revision.map((s) => tk(`${f("Cliente", s.correo)}${f("Código", s.codigo)}${f("Plan", per(s) + " · " + plata(s))}${f("Medio", MEDIO[s.tipo] + (s.banco ? " · " + s.banco : ""))}${f("N.º de operación", s.operacion)}${f("Fecha del pago", diaL(s.fecha_pago))}
          ${s.repetida ? `<p class="sheet-note" role="alert"><b>Atención:</b> otro pago usa este mismo número de operación. Compruébalo antes de aprobar.</p>` : ""}
          <div class="sb-form">${campo("im-" + s.id, "Importe que entró en tu cuenta", "", 'inputmode="decimal" placeholder="0.00"')}${campo("mo-" + s.id, "Motivo, solo si rechazas", "", 'maxlength="200"')}</div>
          <div class="opts row"><button class="opt primary" type="button" data-h="aprobar" data-id="${s.id}">Aprobar</button><button class="opt" type="button" data-h="rechazar" data-id="${s.id}">Rechazar</button></div>`)).join("") + nada("Comprueba el ingreso en tu Yape, Plin o banco. Una captura del cliente no es prueba de que el dinero llegó.") : nada("No hay pagos por revisar."))
        + (d.pendientes.length ? `<p class="sheet-h4">Todavía no pagan</p>${d.pendientes.map((s) => tk(f("Cliente", s.correo) + f(s.codigo, per(s) + " · " + plata(s)) + f("Solicitado", diaL(s.creado)))).join("")}` : ""),
      clientes: () => (d.clientes.length ? d.clientes.map((c) => tk(f("Cliente", c.correo) + f("Plan", per(c)) + f("Estado", EST[c.estado] || c.estado) + f(c.estado === "expired" ? "Venció" : "Vence", diaL(c.periodo_fin)))).join("") : nada("Todavía no tienes clientes con plan.")),
      historial: () => (d.historial.length ? d.historial.map((s) => tk(f("Cliente", s.correo) + f(s.codigo, ESTP[s.estado]) + f("Plan", per(s) + " · " + plata(s)) + f("Operación", s.operacion) + f("Decidido", diaL(s.decidido)) + f("Vigente hasta", s.estado === "aprobado" && diaL(s.hasta)) + f("Motivo", s.motivo)
          + (s.anulable ? `<details class="sheet-note"><summary>Anular este pago</summary><div class="sb-form">${campo("mo-" + s.id, "Motivo", "", 'maxlength="200"')}</div><div class="opts"><button class="opt" type="button" data-h="anular" data-id="${s.id}">Anular y quitar este periodo</button></div></details>` : ""))).join("") : nada("Aún no has resuelto ningún pago."))
        + `<p class="sheet-h4">Registro de auditoría</p>${d.auditoria.map((a) => tk(f(ACC[a.accion] || a.accion, diaL(a.fecha)) + f({ propietario: "Propietario", cliente: "Cliente" }[a.quien] || a.quien, a.codigo || " ") + (a.detalle ? `<p class="sheet-note">${esc(a.detalle)}</p>` : ""))).join("") || nada("Sin movimientos.")}`,
      lanzamiento: () => {
        const fe = (x) => diaL(new Date(x * 1000).toISOString()), copia = (k, t) => (z[k].length ? `<button class="opt" type="button" data-h="copia" data-id="${k}">${t} (${z[k].length})</button>` : "");
        const correo = `<div class="opts" style="margin-top:12px">${copia("correos", "Copiar correos de usuarios actuales")}${z.anunciado ? copia("sin_ver", "Copiar correos de quienes no vieron el aviso") : ""}</div>${nada("Escríbeles desde tu correo y ponlos en copia oculta (CCO). CAJA no envía correos.")}`;
        if (!z.anunciado) return `<p class="sheet-h4">Todavía no se anuncia</p>${nada("Todos usan CAJA gratis y no corre ningún plazo. Tus precios no se muestran.")}${tk(f("Usuarios actuales en la nube", String(z.actuales)) + f("Precio publicado", z.hay_plan ? "Listo" : "Falta") + f("Medio de pago", z.hay_plan && z.hay_medio ? "Listo" : "Falta"))}
          ${nada(`<b>Al anunciar:</b> los usuarios actuales ven el aviso y tienen ${z.dias} días gratis desde ese momento. Los nuevos necesitan un plan desde el primer día. <b>No se puede repetir ni deshacer.</b>`)}
          <div class="sb-form">${campo("an-c", "Escribe ANUNCIAR para confirmar", "", 'autocapitalize="characters"')}</div><div class="opts"><button class="opt primary" type="button" data-h="anunciar">Publicar el anuncio</button></div>${correo}`;
        return `<p class="sheet-h4">Transición</p>${tk(f("Anunciado", fe(z.anunciado)) + f("Gratis hasta", fe(z.fin)) + f("Usuarios actuales", String(z.actuales)) + f("Vieron el aviso", String(z.vieron)) + f("Ya tienen plan", String(z.con_plan)))}${correo}
          ${z.pedidos.length ? `<p class="sheet-h4">Piden ser reconocidos</p>${nada("Dicen que usaban CAJA sin cuenta antes del anuncio. Si aceptas, tienen los días gratis que queden.")}${z.pedidos.map((p) => tk(f("Correo", p.correo) + f("Creó su cuenta", diaL(p.cuenta_desde)) + `<div class="opts row"><button class="opt primary" type="button" data-h="reconoce" data-id="${p.id}">Aceptar</button><button class="opt" type="button" data-h="niega" data-id="${p.id}">No aceptar</button></div>`)).join("")}` : ""}`;
      },
      ajustes: () => {
        const m = edita && edita !== "nuevo" ? d.metodos.find((x) => x.id === edita) || {} : {};
        return `<p class="sheet-h4">Precios</p>${["mensual", "anual"].map((p) => { const x = d.planes.find((y) => y.periodo === p); return tk(`${f("Plan " + p, x ? plata(x) : "No se ofrece")}<div class="sb-form">${campo("pr-" + p, "Precio " + p, x ? x.importe : "", 'inputmode="decimal" placeholder="0.00"')}${elige("mn-" + p, "Moneda", [["PEN", "Soles (S/)"], ["USD", "Dólares (US$)"]], x && x.moneda)}</div><div class="opts row"><button class="opt primary" type="button" data-h="plan" data-id="${p}">Guardar</button>${x ? `<button class="opt" type="button" data-h="sinplan" data-id="${p}">Dejar de ofrecer</button>` : ""}</div>`); }).join("")}
          ${nada("Un precio nuevo vale para las solicitudes siguientes. Las abiertas conservan el suyo.")}
          <p class="sheet-h4">Medios de pago</p>${d.metodos.map((x) => tk(f("Medio", MEDIO[x.tipo] + (x.banco ? " · " + x.banco : "")) + f("Titular", x.titular) + f(x.tipo === "transferencia" ? "Cuenta" : "Celular", x.numero) + f("CCI", x.cci) + f("Moneda", x.moneda) + `<div class="opts row"><button class="opt" type="button" data-h="edita" data-id="${x.id}">Cambiar</button><button class="opt" type="button" data-h="quita" data-id="${x.id}">Quitar</button></div>`)).join("") || nada("Agrega al menos uno para poder vender.")}
          ${edita ? tk(`<div class="sb-form">${elige("me-t", "Medio", Object.entries(MEDIO), m.tipo)}${campo("me-n", "Titular", m.titular, 'maxlength="80"')}${campo("me-c", "Celular o número de cuenta", m.numero, 'inputmode="numeric" maxlength="30"')}<div id="me-b0">${campo("me-b", "Banco", m.banco || "", 'maxlength="40"')}${campo("me-i", "CCI (opcional)", m.cci || "", 'inputmode="numeric" maxlength="30"')}${elige("me-m", "Moneda", [["PEN", "Soles (S/)"], ["USD", "Dólares (US$)"]], m.moneda)}</div></div><div class="opts row"><button class="opt primary" type="button" data-h="metodo">Guardar medio</button><button class="opt" type="button" data-h="nada">Volver</button></div>`) : `<div class="opts" style="margin-top:18px"><button class="opt" type="button" data-h="edita" data-id="nuevo">Agregar medio de pago</button></div>`}
          ${nada("Los clientes con una solicitud abierta ven estos datos. Nunca escribas tarjetas, claves ni códigos.")}
          <p class="sheet-h4">Días de gracia</p><div class="sb-form">${campo("gr", "Días de acceso después de vencer (0 a 60)", String(d.gracia), 'inputmode="numeric"')}</div><div class="opts" style="margin-top:12px"><button class="opt" type="button" data-h="gracia">Guardar</button></div>`;
      },
    };
    const $ = (id) => caja.querySelector("#" + CSS.escape(id)), val = (id) => (($(id) || {}).value || "").trim(), dice = (t) => { const m = $("poMsg"); if (m) m.textContent = t; };
    const banco = () => { if ($("me-b0")) $("me-b0").hidden = val("me-t") !== "transferencia"; };
    function pinta() {
      if (!vivo()) return;
      caja.innerHTML = `<div id="poRaiz"><div class="opts row">${[["revision", `Por revisar (${d.revision.length})`], ["clientes", "Clientes"], ["historial", "Historial"], ["ajustes", "Precios y medios"], ["lanzamiento", "Lanzamiento"]].map(([k, t]) => `<button class="opt" style="grid-column:auto${k === vista ? ";box-shadow:inset 0 0 0 2px var(--gold)!important" : ""}" type="button" data-v="${k}" aria-pressed="${k === vista}">${t}</button>`).join("")}</div><p class="sheet-note" id="poMsg" role="status">${esc(nota)}</p>${V[vista]()}</div>`;
      nota = ""; banco(); $("poRaiz").onclick = toca; $("poRaiz").onchange = banco;
    }
    async function trae() {
      try { const [a, b] = await Promise.all([admin(), lanzamiento()]); d = a; z = b; pinta(); }
      catch (e) { if (vivo()) { caja.innerHTML = `<p class="sheet-note" role="status">${esc(e.message || "No se pudo abrir el panel.")}</p>`; } }
    }
    // "d" es lo que está pintado: al decidir se envía la versión vista, y el servidor la rechaza si el cliente cambió algo después
    async function toca(ev) {
      const t = ev.target.closest("[data-v], [data-h]"); if (!t) return;
      if (t.dataset.h === "actualiza") { t.disabled = true; nota = "Solicitud actualizada. Revísala otra vez."; return trae(); }
      if (t.dataset.v) { vista = t.dataset.v; edita = null; caja.innerHTML = `<p class="sheet-note" role="status">Cargando…</p>`; return trae(); }   // se pinta una sola vez, con datos frescos: lo que se ve es lo que se decide, y nada borra lo escrito
      const h = t.dataset.h, id = t.dataset.id, monto = (x) => x.replace(",", ".");
      if (h === "copia") { try { await navigator.clipboard.writeText(z[id].join(", ")); dice("Correos copiados."); } catch (e) { dice("No se pudo copiar."); } return; }
      if (h === "edita" || h === "nada") { edita = h === "edita" ? id : null; pinta(); if ($("me-t")) $("me-t").focus(); return; }
      const s = [...d.revision, ...d.historial].find((x) => x.id === id), x = { id, ...(s && { version: s.version, operacion: s.operacion, fecha: s.fecha_pago, metodo: s.metodo }), motivo: val("mo-" + id) }; let pide, hecho;
      if (h === "aprobar") { if (!val("im-" + id)) return dice("Escribe el importe que entró en tu cuenta."); if (!confirm(`¿Aprobar el pago de ${s.correo || s.codigo}? Operación ${s.operacion}, ${plata(s)}. Se activará su plan ${s.periodo}.`)) return; pide = ["decidir", { ...x, accion: h, importe: monto(val("im-" + id)), motivo: null }]; hecho = "Pago aprobado. El plan ya está activo."; }
      else if (h === "rechazar" || h === "anular") { if (!x.motivo) return dice("Escribe el motivo. El cliente lo verá."); if (!confirm(h === "anular" ? "¿Anular este pago? El cliente perderá ese periodo." : "¿Rechazar este pago?")) return; pide = ["decidir", { ...x, accion: h }]; hecho = h === "anular" ? "Pago anulado." : "Pago rechazado."; }
      else if (h === "plan") { pide = ["plan", { periodo: id, moneda: val("mn-" + id), importe: monto(val("pr-" + id)) }]; hecho = "Precio guardado."; }
      else if (h === "sinplan") { if (!confirm(`¿Dejar de ofrecer el plan ${id}? Quien ya lo tiene lo conserva.`)) return; pide = ["plan", { periodo: id, activo: false }]; hecho = "El plan ya no se ofrece."; }
      else if (h === "quita") { if (!confirm("¿Quitar este medio de pago?")) return; pide = ["metodo", { id, activo: false }]; hecho = "Medio quitado."; }
      else if (h === "metodo") { pide = ["metodo", { id: edita === "nuevo" ? null : edita, tipo: val("me-t"), titular: val("me-n"), numero: val("me-c"), banco: val("me-b"), cci: val("me-i"), moneda: val("me-m") }]; hecho = "Medio de pago guardado."; }
      else if (h === "gracia") { pide = ["gracia", { dias: val("gr") }]; hecho = "Días de gracia guardados."; }
      else if (h === "anunciar") { if (val("an-c") !== "ANUNCIAR") return dice("Escribe ANUNCIAR para confirmar."); if (!confirm(`¿Publicar el anuncio ahora? Empiezan los ${z.dias} días y no se puede deshacer.`)) return; pide = ["anunciar", { confirma: "ANUNCIAR" }]; hecho = "Anuncio publicado. El plazo empezó ahora."; }
      else if (h === "reconoce" || h === "niega") { pide = ["reconocer", { id, acepta: h === "reconoce" }]; hecho = h === "reconoce" ? "Usuario reconocido." : "Pedido no aceptado."; }
      t.disabled = true;
      try { await admin(...pide); edita = null; nota = hecho; await trae(); } catch (e) { dice(e.message || "No se pudo completar.");
        if (e.status === 409 && $("poMsg")) { $("poMsg").insertAdjacentHTML("beforeend", '<span class="opts" style="margin-top:10px"><button class="opt" type="button" data-h="actualiza">Actualizar solicitud</button></span>'); caja.querySelectorAll(`[data-id="${CSS.escape(id || "")}"]`).forEach((z) => (z.hidden = true)); }
        $("poMsg") && $("poMsg").scrollIntoView({ block: "nearest" }); } finally { t.disabled = false; }
    }
    return trae();
  },
};
