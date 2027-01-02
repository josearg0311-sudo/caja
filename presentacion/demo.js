// Demostración de CAJA. Datos ficticios en memoria: no usa localStorage, IndexedDB, cookies ni red, y no comparte código ni datos con la aplicación.
(() => {
  "use strict";
  const HOY = 22, DIAS = 10, PRESUPUESTO = 2200, FIJOS = 134.9, TC = 3.5;   // 22 de enero; quedan 10 días contando hoy
  const CATS = { Comida: "#dfc07f", Mercado: "#c79a52", Hogar: "#f7e6b8", Transporte: "#6fa8c9", Servicios: "#5f9c7c", Salud: "#c98a72", Suscripciones: "#9be3b5", Otros: "#a9b8ad" };
  const NOM = { yape: "Yape", bcp: "BCP", efe: "Efectivo", aho: "Ahorro" };
  const inicio = () => ({
    saldo: { yape: 636.5, bcp: 5760.7, efe: 272.8, aho: 420 }, chat: [{ t: "Escribe un gasto o un ingreso como si fuera un mensaje. Por ejemplo: pagué 18 de menú con Yape." }],
    movs: [[22, "Menú", 14, "Comida", "yape"], [22, "Desayuno", 7.5, "Comida", "efe"], [21, "Menú", 15, "Comida", "yape"], [21, "Taxi", 11.5, "Transporte", "yape"], [20, "Venta de mochila", -220, "Ingreso", "yape"], [19, "Internet", 79.9, "Servicios", "bcp"], [18, "Almuerzo", 18, "Comida", "yape"], [16, "Mercado", 92.3, "Mercado", "bcp"], [14, "Farmacia", 38.5, "Salud", "efe"], [12, "Clases particulares", -180, "Ingreso", "yape"], [11, "Pasajes", 24, "Transporte", "efe"], [9, "Pollería", 62, "Comida", "yape"], [7, "Streaming", 44.9, "Suscripciones", "bcp"], [6, "Menú", 16, "Comida", "yape"], [4, "Mercado", 186.4, "Mercado", "bcp"], [2, "Alquiler", 850, "Hogar", "bcp"], [1, "Sueldo", -2400, "Ingreso", "bcp"]].map(([d, n, m, c, k], i) => ({ id: i, d, n, m, c, k })),
  });
  let S = inicio(), vista = "inicio", hoja = null, sel = "yape", busca = "", aviso = null, sig = 100, nuevo = null, vioAnalisis = false, origen = ".a-v";
  const hecho = (k) => (k === "analisis" ? vioAnalisis : S.movs.some((x) => x.paso === k));   // la marca sale de lo registrado: al deshacer, se quita sola
  const app = document.getElementById("app"), $ = (q) => app.querySelector(q);
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"), r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const num = (v) => Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), plata = (v, k) => (v < 0 ? "−" : "") + (k === "aho" ? "US$ " : "S/ ") + num(v);
  const gastado = () => r2(S.movs.reduce((s, x) => s + (x.m > 0 ? x.m : 0), 0)), entro = () => r2(-S.movs.reduce((s, x) => s + (x.m < 0 ? x.m : 0), 0)), deHoy = () => r2(S.movs.reduce((s, x) => s + (x.d === HOY && x.m > 0 ? x.m : 0), 0));
  const total = () => r2(S.saldo.yape + S.saldo.bcp + S.saldo.efe + S.saldo.aho * TC);
  const porDia = () => (PRESUPUESTO - gastado() + deHoy() - FIJOS) / DIAS, libre = () => r2(porDia() - deHoy());   // la misma cuenta que hace la app con presupuesto y pagos fijos
  // Un monto se acepta solo si tiene una lectura. En el Perú la coma separa miles y el punto decimales: 1,500 son mil quinientos.
  function leerMonto(t) {
    const o = String(t).trim(), x = o.replace(/^s\/\.?\s*/i, "").replace(/\s*soles?$/i, ""), mal = "Escribe un monto válido, por ejemplo 1,500 o 42.50."; let n = null, d;
    if (/^[1-9]\d{0,2}(,\d{3})+(\.\d{1,2})?$/.test(x)) n = x.replace(/,/g, ""); else if (/^[1-9]\d{0,2}(\.\d{3})+,\d{1,2}$/.test(x)) n = x.replace(/\./g, "").replace(",", "."); else if (/^[1-9]\d{0,2}( \d{3})+([.,]\d{1,2})?$/.test(x)) n = x.replace(/ /g, "").replace(",", "."); else if (/^\d+([.,]\d{0,2})?$/.test(x)) n = x.replace(",", ".");
    else if ((d = /^([1-9]\d{0,2})\.(\d{3})$/.exec(x))) return { e: `«${x}» puede ser S/ ${num(+(d[1] + d[2]))} o S/ ${num(r2(+x))}. Escríbelo sin el punto o con dos decimales.` };
    if (n === null) return { e: mal }; const v = r2(+n); return v > 0 ? v < 1e5 ? { v } : { e: "La demostración acepta montos menores de S/ 100,000." } : { e: "El monto debe ser mayor que cero." };
  }
  const cats = () => Object.entries(S.movs.reduce((o, x) => { if (x.m > 0) o[x.c] = r2((o[x.c] || 0) + x.m); return o; }, {})).sort((a, b) => b[1] - a[1]);
  const IC = { inicio: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", historial: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01", analisis: "M5 20v-6M12 20V5M19 20v-9", chat: "M4 5h16v11H9l-5 4z", mas: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6L6 18", va: "M5 12h14M13 6l6 6-6 6" };
  const ic = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
  const mov = (x) => `<div class="a-m${x.id === nuevo ? " nu" : ""}"><i data-c="${CATS[x.c] || "#9be3b5"}"></i><div>${esc(x.n)}<small>${NOM[x.k]} · ${x.d === HOY ? "hoy" : x.d === HOY - 1 ? "ayer" : x.d + " ene."}</small></div><b class="${x.m < 0 ? "in" : ""}">${x.m < 0 ? "+" : "−"}${num(x.m)}</b></div>`;
  const V = {
    inicio: () => `<div class="a-tot"><span>Tienes en total, en soles</span><b>${plata(total())}</b></div><div class="a-cu">${Object.keys(NOM).map((k) => `<button type="button" class="k-${k}" data-d="cuenta" data-k="${k}" aria-pressed="${sel === k}"><span>${NOM[k]}</span><b>${plata(S.saldo[k], k)}</b></button>`).join("")}</div>
      <div class="a-p"><div class="a-pue${libre() < 0 ? " mal" : ""}"><span>${libre() < 0 ? "Hoy te pasaste por" : "Hoy puedes gastar"}</span><b>S/ ${num(libre())}</b></div><div class="a-l"><i data-w="${porDia() > 0 ? Math.min(100, deHoy() / porDia() * 100) : 100}"></i></div></div>
      <div class="a-ac"><button type="button" data-d="voucher">Voucher</button><button type="button" data-d="gasto">Gasto</button><button type="button" data-d="ingreso">Ingreso</button></div>
      <div class="a-h"><span>Últimos movimientos</span><button type="button" data-d="ver" data-k="historial">Ver todos</button></div><div class="a-p a-lista">${S.movs.slice(0, 4).map(mov).join("")}</div>`,
    historial: () => `<input id="dBusca" type="search" placeholder="Buscar: menú, yape, 14…" aria-label="Buscar en los movimientos de ejemplo" value="${esc(busca)}"><div id="dLista">${lista()}</div>`,
    analisis: () => { let a = 0; const t = gastado(), C = 2 * Math.PI * 88; return `<div class="a-p"><div class="a-anillo"><svg viewBox="0 0 200 200" aria-hidden="true">${cats().map(([k, v]) => { const l = v / t * C, s = `<circle cx="100" cy="100" r="88" fill="none" stroke="${CATS[k]}" stroke-width="7" stroke-dasharray="${Math.max(1, l - 4).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-a).toFixed(2)}" transform="rotate(-90 100 100)"/>`; a += l; return s; }).join("")}</svg><div>Gastaste<b>S/ ${num(t)}</b>en enero</div></div><div class="a-tot a-mes"><span>Entró <b class="in">${plata(entro())}</b></span><span>Te quedó <b>${plata(r2(entro() - t))}</b></span></div></div><div class="a-p a-lista">${cats().map(([k, v]) => `<div class="a-m"><i data-c="${CATS[k]}"></i><div>${k}<small>${Math.round(v / t * 100)}% del mes</small></div><b>${num(v)}</b></div>`).join("")}</div>`; },
    chat: () => `<div class="a-chat" aria-live="polite">${S.chat.map((x) => `<p class="${x.yo ? "yo" : ""}">${esc(x.t)}</p>`).join("")}</div>`,
  };
  function lista() { const q = llano(busca), l = S.movs.filter((x) => !q || llano(x.n + " " + x.c + " " + NOM[x.k] + " " + num(x.m)).includes(q)); return l.length ? `<div class="a-p a-lista">${l.map(mov).join("")}</div>` : `<p>No hay movimientos con «${esc(busca)}».</p>`; }
  const opc = (k0) => ["yape", "bcp", "efe"].map((k) => `<option value="${k}"${k === k0 ? " selected" : ""}>${NOM[k]}</option>`).join("");
  const H = {
    reg: (h) => { const l = h.v ? leerMonto(h.v) : {}, v = l.v || 0, duda = h.v && l.e && /[1-9]/.test(h.v), q = r2(S.saldo[h.k] + (h.in ? v : -v)); return `<header><span>${h.in ? "Nuevo ingreso" : "Nuevo gasto"}</span><button class="a-x" type="button" data-d="cierra" aria-label="Cerrar">${ic("x")}</button></header><div class="a-seg"><button type="button" data-d="tipo" aria-pressed="${!h.in}">Gasto</button><button type="button" data-d="tipo" data-k="1" aria-pressed="${!!h.in}">Ingreso</button></div>
      <div class="a-num" aria-live="polite"><i>S/</i>${esc(h.v || "0")}</div><p class="a-q">${duda ? esc(l.e) : `Te quedarían ${plata(q)}`}</p><label>Cuenta<select id="dCuenta">${opc(h.k)}</select></label>${h.in ? "" : `<div class="a-cats" role="group" aria-label="Categoría">${["Comida", "Mercado", "Transporte", "Salud", "Otros"].map((c) => `<button type="button" data-d="cat" data-k="${c}" aria-pressed="${h.c === c}">${c}</button>`).join("")}</div>`}
      <div class="a-tec">${[1, 2, 3, 4, 5, 6, 7, 8, 9, ".", 0, "⌫"].map((t) => `<button type="button" data-d="tecla" data-k="${t}"${t === "⌫" ? ' aria-label="Borrar"' : ""}>${t}</button>`).join("")}</div><button class="a-ok" type="button" data-d="guarda"${v > 0 ? "" : " disabled"}>Guardar ${h.in ? "ingreso" : "gasto"}</button>`; },
    vou: () => `<header><span>Revisa el voucher</span><button class="a-x" type="button" data-d="cierra" aria-label="Cerrar">${ic("x")}</button></header><div class="a-vou"><img src="img/comprobante.webp" width="360" height="380" alt="Comprobante de ejemplo: S/ 42.50, Botica Ejemplo"><p>Datos propuestos a partir de un comprobante ficticio. Revísalos antes de registrar.</p></div>
      <label>Monto en soles<input id="dMonto" inputmode="decimal" value="42.50"></label><label>¿A quién le pagaste?<input id="dQuien" maxlength="30" value="Botica Ejemplo"></label><label>Cuenta<select id="dCuenta">${opc("bcp")}</select></label><label>Categoría<select id="dCat">${Object.keys(CATS).map((c) => `<option${c === "Salud" ? " selected" : ""}>${c}</option>`).join("")}</select></label><p id="dMal" role="alert"></p><button class="a-ok" type="button" data-d="voucherok">Registrar</button>`,
  };
  function pinta() {
    const arriba = $(".a-v") && $(".a-v").scrollTop, hy = hoja && hoja.pintada && $(".a-hoja") ? $(".a-hoja").scrollTop : 0, tras = hoja ? " inert" : "", t = { inicio: "CAJA", historial: "Historial", analisis: "Análisis", chat: "Chat" }, tab = (k, n) => `<button type="button" data-d="ver" data-k="${k}"${vista === k ? ' aria-current="page"' : ""}>${ic(k)}${n}</button>`;
    app.innerHTML = `<div class="a-cab"${tras}><b>${t[vista]}</b><span>Ejemplo, 22 de enero</span></div><div class="a-v"${tras} tabindex="0" role="group" aria-label="${t[vista]}">${V[vista]()}</div>${vista === "chat" ? `<form class="a-esc"${tras}><input id="dMsj" autocomplete="off" maxlength="80" placeholder="Ej: pagué 18 de menú" aria-label="Escribe un movimiento de ejemplo"><button type="submit" aria-label="Enviar">${ic("va")}</button></form>` : ""}
      <div class="a-tab"${tras}>${tab("inicio", "Inicio")}${tab("historial", "Historial")}<button class="mas-b" type="button" data-d="gasto" aria-label="Registrar un gasto">${ic("mas")}</button>${tab("analisis", "Análisis")}${tab("chat", "Chat")}</div>${aviso && !hoja ? `<div class="a-av" role="status"><span>${esc(aviso.t)}</span>${aviso.mov ? '<button type="button" data-d="deshacer">Deshacer</button>' : ""}</div>` : ""}${hoja ? `<div class="a-hoja" role="dialog" aria-modal="true" tabindex="-1" aria-label="${hoja.q === "vou" ? "Revisa el voucher" : "Registrar movimiento"}">${H[hoja.q](hoja)}</div>` : ""}`;
    estilos(); if (hoja) { $(".a-hoja").scrollTop = hy; hoja.pintada = true; } const v = $(".a-v"); if (vista === "chat") v.scrollTop = v.scrollHeight; else if (arriba && !nuevo) v.scrollTop = arriba;
    document.querySelectorAll("#pasos li").forEach((l) => { const ya = hecho(l.dataset.paso); l.classList.toggle("ya", ya); if (ya) l.setAttribute("aria-label", "Hecho"); else l.removeAttribute("aria-label"); });
  }
  // sin estilos en línea dentro del HTML: la política de la página los bloquea
  function estilos() { app.querySelectorAll("[data-w]").forEach((e) => { e.style.width = (+e.dataset.w).toFixed(1) + "%"; }); app.querySelectorAll("[data-c]").forEach((e) => { e.style.background = e.dataset.c; }); }
  let reloj = 0; function avisa(t, m) { aviso = { t, mov: m }; clearTimeout(reloj); reloj = setTimeout(() => { aviso = null; const a = $(".a-av"); if (a) a.remove(); }, 7000); }
  function anota(n, m, c, k, paso) { const x = { id: sig++, d: HOY, n, m: r2(m), c, k, paso }; S.movs.unshift(x); S.saldo[k] = r2(S.saldo[k] - x.m); nuevo = x.id; sel = k; return x; }
  function quita(x) { S.movs = S.movs.filter((y) => y !== x); S.saldo[x.k] = r2(S.saldo[x.k] + x.m); nuevo = null; }
  const llano = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  // Devuelve el movimiento o, si hay cualquier duda, { e: qué falta aclarar }. Nunca completa un monto por su cuenta.
  function entiende(t) {
    const q = llano(t), ns = [...q.matchAll(/\d(?:[\d.,]*\d)?/g)], falta = { e: "Incluye el monto en números, por ejemplo: pagué 12 de taxi." }; if (!ns.length) return falta;
    if (/[?¿]/.test(q)) return { e: "Aquí anotas lo que ya pagaste o cobraste. Lo que puedes gastar está en Inicio." };
    if (/\b(no|voy a|pagare|gastare|cobrare|debo pagar|tengo que)\b/.test(q) || /(^|[^a]\s|^)manana\b/.test(q) && !/\b(esta|la) manana\b/.test(q)) return { e: "Anota solo lo que ya pasó, por ejemplo: pagué 12 de taxi." };
    if (/dolar|\busd\b|\$/.test(q)) return { e: "En esta demostración los mensajes se anotan en soles." };
    if (/\bprest|\bdebo\b|\bdeben?\b|\bfi(e|ado)\b|\bdevolvi/.test(q)) return { e: "La demostración no anota préstamos. Prueba con un gasto o un ingreso." };
    const ks = [["yape", /\byape(e|aron)?\b/], ["bcp", /\bbcp\b/], ["efe", /\befectivo\b/]].filter(([, r]) => r.test(q)).map(([k]) => k);
    if (ks.length > 1 || /\b(transferi|pase)\b/.test(q)) return { e: "La demostración no hace transferencias. Escribe un gasto o un ingreso con una sola cuenta." };
    if (!ks.length && /\b(plin|tarjeta|bbva|interbank|scotiabank|banbif|visa|mastercard|ahorros?|banco)\b/.test(q)) return { e: "Este ejemplo anota en Yape, BCP o Efectivo. Escribe una de esas cuentas." };
    if (ns.length > 1) return { e: `Veo más de un número (${ns.map((x) => x[0]).join(" y ")}). Escribe un solo movimiento con su monto total.` };
    const [m] = ns[0], an = q.slice(0, ns[0].index), de = q.slice(ns[0].index + m.length); if (/-\s*$|\b(a las?|el|el dia)\s+$/.test(an) || /^\s*%/.test(de)) return falta;
    if (/^\s*(mil|millon|millones|lucas?|k)\b/.test(de)) return { e: "Escribe el monto completo en números, por ejemplo: 2,000." };
    const u = /^\s+([a-z]{3,}s)\b/.exec(de); if (u && !/^(soles|gas|bus|los|las|mas)$/.test(u[1])) return { e: `¿${m} es el monto o la cantidad de ${u[1]}? Escríbelo así: pagué ${m} soles de ${u[1]}.` };
    const l = leerMonto(m); if (l.e) return l;
    const ent = !/\b(pague|gaste|compre|pagamos|gastamos)\b/.test(q) && /\b(cobre|recibi|vendi|gane|ingreso|sueldo|me (pagaron|pago|deposit\w*|transfirieron|yapearon))\b/.test(q);
    const c = ent ? "Ingreso" : (Object.entries({ Comida: /\b(menus?|almuerzos?|cena|desayunos?|cafe|pollo|comida|pizza)\b/, Transporte: /\b(taxi|pasajes?|bus|gasolina|combi|uber)\b/, Mercado: /\b(mercado|super|supermercado|tienda|bodega)\b/, Salud: /\b(farmacia|botica|medic\w*|pastillas?)\b/, Servicios: /\b(luz|agua|internet|telefono|gas)\b/, Hogar: /\balquiler\b/ }).find(([, r]) => r.test(q)) || ["Otros"])[0];
    const n = t.replace(m, " ").replace(/(^|\s)(s\/\.?|soles?|pagu[eé]|gast[eé]|compr[eé]|cobr[eé]|recib[ií]|vend[ií]|me pagaron|me pag[oó]|gan[eé])(?=[\s,.]|$)/gi, " ").replace(/\s+(con|en|por|a)\s+(mi\s+)?(yape|bcp|efectivo)(?=[\s,.!]|$)/gi, " ").replace(/\s+/g, " ").replace(/^[\s,.;:!]+|[\s,.;:!]+$/g, "").replace(/^((de|por|en|del|un|una|el|la)(\s+|$))+/i, "").replace(/\s+(de|por|en|con|a)$/i, "").slice(0, 30);
    return { v: l.v, c, k: ks[0] || "yape", sinCuenta: !ks.length, ent, n: n ? n[0].toUpperCase() + n.slice(1) : ent ? "Ingreso" : "Gasto" };
  }
  function ve(k) { vista = k; hoja = null; nuevo = null; if (k === "analisis") vioAnalisis = true; }
  const A = {
    ver: (k) => ve(k), cuenta: (k) => { sel = k; }, gasto: () => { hoja = { q: "reg", v: "", c: "Comida", k: sel === "aho" ? "yape" : sel }; }, ingreso: () => { A.gasto(); hoja.in = true; }, voucher: () => { hoja = { q: "vou" }; }, cierra: () => { hoja = null; },
    tipo: (k) => { hoja.in = !!k; }, cat: (k) => { hoja.c = k; },
    tecla: (k) => { let v = hoja.v; if (k === "⌫") v = v.slice(0, -1); else if (k === ".") v = /[.,]/.test(v) ? v : (v || "0") + "."; else if (/[.,]\d\d$/.test(v) || /^\d{5}$/.test(v)) return; else v = v === "0" ? k : v + k; hoja.v = v; },
    guarda: () => { const h = hoja, v = leerMonto(h.v).v; if (!v) return false; const x = anota(h.in ? "Ingreso" : h.c, h.in ? -v : v, h.in ? "Ingreso" : h.c, h.k, h.in ? "" : "gasto"); ve("inicio"); nuevo = x.id; avisa(`${h.in ? "Ingreso" : "Gasto"} de ${plata(v)} registrado`, x); },
    voucherok: () => { const c = $("#dMonto"), l = leerMonto(c.value); if (l.e) { $("#dMal").textContent = l.e; c.setAttribute("aria-invalid", "true"); c.focus(); return false; } const x = anota($("#dQuien").value.trim() || "Voucher", l.v, $("#dCat").value, $("#dCuenta").value, "voucher"); ve("inicio"); nuevo = x.id; avisa(`Voucher de ${plata(l.v)} registrado`, x); },
    deshacer: () => { quita(aviso.mov); avisa("Movimiento deshecho"); }, reinicia: () => { S = inicio(); vista = "inicio"; hoja = aviso = nuevo = null; sel = "yape"; busca = ""; vioAnalisis = false; },
  };
  A["guia-gasto"] = () => { ve("inicio"); A.gasto(); }; A["guia-voucher"] = () => { ve("inicio"); A.voucher(); }; A["guia-chat"] = () => ve("chat"); A["guia-analisis"] = () => ve("analisis");
  const enfoca = (e) => e && e.focus({ preventScroll: true });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-d]"); if (!b || b.disabled) return; const d = b.dataset.d, k = b.dataset.k, abria = hoja; if (d !== "deshacer" && !["tecla", "tipo", "cat"].includes(d)) nuevo = null;
    const s = b.classList.contains("mas-b") ? "#app .mas-b" : (app.contains(b) ? "#app .a-v " : "") + `[data-d="${d}"]`; if (A[d](k) === false) return; pinta();
    if (d.startsWith("guia-") || d === "reinicia") { app.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
    // el foco entra en la hoja al abrirla, vuelve a donde estaba al cerrarla y, si no, se queda en el mismo control
    if (hoja && hoja !== abria) { origen = s; return enfoca($(".a-hoja")); } if (d === "cierra") return enfoca(document.querySelector(origen) || $(".a-v")); if (d === "tecla" && e.detail) return enfoca($(".a-hoja"));
    enfoca(d === "guia-chat" ? $("#dMsj") : app.contains(document.activeElement) || b.isConnected ? null : $(`[data-d="${d}"]${k ? `[data-k="${k}"]` : ""}`) || $(".a-v"));
  });
  app.addEventListener("input", (e) => { if (e.target.id === "dBusca") { busca = e.target.value; $("#dLista").innerHTML = lista(); estilos(); } });
  app.addEventListener("change", (e) => { if (e.target.id === "dCuenta" && hoja && hoja.q === "reg") { hoja.k = e.target.value; pinta(); $("#dCuenta").focus({ preventScroll: true }); } });
  app.addEventListener("keydown", (e) => {
    if (!hoja) return; const h = $(".a-hoja"), campo = e.target.matches("input, select"), reg = hoja.q === "reg";
    if (e.key === "Escape") { hoja = null; pinta(); enfoca(document.querySelector(origen) || $(".a-v")); return; }
    if (e.key === "Tab") { const l = [...h.querySelectorAll("button:not(:disabled), input, select")], i = l.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter" && (e.target === h || e.target.matches("input"))) { e.preventDefault(); $(".a-ok").click(); return; }
    // con el teclado se escribe tal cual, también la coma de miles; si queda dudoso, la hoja lo dice y no deja guardar
    if (reg && !campo && (/^[\d.,]$/.test(e.key) || e.key === "Backspace")) { e.preventDefault(); hoja.v = e.key === "Backspace" ? hoja.v.slice(0, -1) : (/^[.,]$/.test(e.key) && !hoja.v ? "0" : hoja.v === "0" && /\d/.test(e.key) ? "" : hoja.v).concat(e.key).slice(0, 10); pinta(); enfoca($(".a-hoja")); }
  });
  app.addEventListener("submit", (e) => {
    e.preventDefault(); const t = $("#dMsj").value.trim(); if (!t) return; S.chat.push({ yo: 1, t }); const r = entiende(t);
    if (r.e) S.chat.push({ t: r.e }); else { anota(r.n, r.ent ? -r.v : r.v, r.c, r.k, "chat"); S.chat.push({ t: `Listo. ${r.ent ? "Ingreso" : "Gasto"}: ${r.n}, ${plata(r.v)}, ${NOM[r.k]}. ${libre() < 0 ? "Hoy te pasaste por" : "Hoy puedes gastar"} ${plata(Math.abs(libre()))}.${r.sinCuenta ? " Usé Yape porque no indicaste la cuenta." : ""}` }); }
    pinta(); $("#dMsj").focus({ preventScroll: true });
  });
  pinta();

  // acceso anticipado: solo aparece con los dos enlaces, el del formulario y el del aviso de privacidad
  const ac = document.getElementById("acceso"), seguro = (u) => { try { return new URL(u).protocol === "https:"; } catch (e) { return false; } };
  if (seguro(ac.dataset.formulario) && seguro(ac.dataset.privacidad)) {
    const p = document.createElement("p"), a = document.createElement("a"), b = document.createElement("a"); p.textContent = "Antes de dejar tus datos, lee "; a.textContent = "cómo los usaremos"; a.href = ac.dataset.privacidad; p.append(a, ". Participar es gratis y voluntario.");
    b.className = "b o"; b.textContent = "Pedir acceso anticipado"; b.href = ac.dataset.formulario; b.rel = a.rel = "noopener noreferrer"; ac.replaceChildren(p, b);
  }
})();
