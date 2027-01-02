// Fallos encontrados al revisar el prelanzamiento: cada prueba falla con la versión anterior (357fd19). node --test pruebas/presentacion-correcciones.test.js
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const R = path.join(__dirname, ".."), T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
let s, u, b; const doc = (f) => fs.readFileSync(path.join(R, "docs/prelanzamiento", f), "utf8");
before(async () => { s = http.createServer((q, a) => { let p = path.normalize(decodeURIComponent(q.url.split("?")[0])); if (p.endsWith("/")) p += "index.html"; fs.readFile(path.join(R, p), (e, d) => { a.writeHead(e ? 404 : 200, { "content-type": T[path.extname(p)] || "application/octet-stream" }); a.end(e ? "" : d); }); }); await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); u = `http://127.0.0.1:${s.address().port}/`; b = await chromium.launch(); });
after(async () => { await b.close(); s.close(); });
async function abre(w = 1280, h = 900, mas = {}) { const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", locale: "es-PE", ...mas }), p = await c.newPage(); p.setDefaultTimeout(3000); p.mal = []; p.on("pageerror", (e) => p.mal.push(e.message)); await p.goto(u + "presentacion/"); await p.evaluate(() => document.fonts.ready); return p; }
const app = (p) => p.innerText("#app"), toca = (p, d, k) => p.click(`#app [data-d="${d}"]${k ? `[data-k="${k}"]` : ""}`), guia = (p, k) => p.click(`[data-d=guia-${k}]`);
const total = async (p) => { await toca(p, "ver", "inicio"); return /S\/ ([\d,]+\.\d\d)/.exec(await app(p))[1]; };

test("1. la página no invita a dejar el correo ni lleva a la aplicación mientras falte el aviso de privacidad", async () => {
  const p = await abre(), t = await p.evaluate(() => document.body.textContent); A.doesNotMatch(t, /correo|crea(r)? (tu|una) cuenta|entra con/i); A.deepEqual(await p.$$eval("a[href]", (l) => l.map((a) => a.getAttribute("href")).filter((x) => x[0] !== "#")), []);
  A.match(await p.innerText("#acceso"), /todavía no están abiertas[\s\S]*aviso de privacidad/i); A.equal(await p.getAttribute("#acceso", "data-formulario"), ""); A.equal(await p.getAttribute("#acceso", "data-privacidad"), ""); A.doesNotMatch(doc("CONTENIDO.md"), /(si )?entras? con tu correo/i);
});

const BIEN = [["1,500", "1,500.00"], ["1,500.50", "1,500.50"], ["1.500,50", "1,500.50"], ["1 500", "1,500.00"], ["12,345.67", "12,345.67"], ["1500", "1,500.00"], ["1500.5", "1,500.50"], ["42,50", "42.50"], ["42,5", "42.50"], ["42.50", "42.50"], ["S/ 20", "20.00"], ["S/.1,500", "1,500.00"], ["20 soles", "20.00"], ["0.50", "0.50"]];
const MAL = ["1.500", "42.555", "0,500", "1,50,000", "1,500,00", "1e3", "-5", "0", "", "abc", "1.2.3", "100000", "1,000,000", "20 dólares", "US$ 20"];
test("2. voucher: 1,500 son mil quinientos; cada formato da su monto exacto", async () => {
  const p = await abre(); for (const [x, y] of BIEN) { await guia(p, "voucher"); await p.fill("#dMonto", x); await toca(p, "voucherok"); A.match(await p.innerText(".a-av"), new RegExp("S/ " + y.replace(/[.]/g, "\\.") + " registrado"), x); await p.click("[data-d=reinicia]"); } A.deepEqual(p.mal, []);
});
test("2. voucher: un monto dudoso o inválido no se registra y explica cómo escribirlo", async () => {
  const p = await abre(); for (const x of MAL) { await guia(p, "voucher"); await p.fill("#dMonto", x); await toca(p, "voucherok"); A.ok((await p.innerText("#dMal")).length > 10, "sin explicación: " + x); await toca(p, "cierra"); A.equal(await total(p), "8,140.00", x); }
  await guia(p, "voucher"); await p.fill("#dMonto", "1.500"); await toca(p, "voucherok"); A.match(await p.innerText("#dMal"), /1,500\.00[\s\S]*1\.50/);
});

for (const [w, h] of [[320, 568], [360, 640], [360, 740], [390, 844], [430, 932], [844, 390], [768, 1024], [1280, 720]]) test(`3. ${w}×${h}: «Probar demostración» deja la demostración a la vista y se puede usar sin desplazar la página`, async () => {
  const p = await abre(w, h, { hasTouch: w < 900 }), n = await p.locator('a[href="#demo"]').count(); A.ok(n >= 3);
  for (let i = 0; i < n; i++) { await p.evaluate(() => scrollTo(0, 0)); await p.locator('a[href="#demo"]').nth(i).click(); const r = await p.evaluate(() => { const q = (e) => { const x = document.querySelector(e).getBoundingClientRect(); return [x.top, x.bottom]; }; return { app: q("#app"), mas: q(".mas-b"), pue: q(".a-pue"), vh: innerHeight }; }); A.ok(r.app[0] >= 0 && r.app[1] <= r.vh + 1, `botón ${i}: ` + JSON.stringify(r)); A.ok(r.mas[1] <= r.vh && r.pue[0] >= 0); }
  const y = await p.evaluate(() => scrollY); await toca(p, "gasto"); await toca(p, "tecla", "5"); const g = await p.evaluate(() => { const e = document.querySelector(".a-ok").getBoundingClientRect(); return [e.top, e.bottom, innerHeight, document.elementFromPoint(e.left + e.width / 2, e.top + e.height / 2)?.className]; }); A.ok(g[0] >= 0 && g[1] <= g[2] && g[3] === "a-ok", "Guardar tapado: " + g); await toca(p, "guarda"); A.match(await app(p), /8,135\.00/); A.equal(await p.evaluate(() => scrollY), y, "la página se movió");
});

for (const [w, h] of [[320, 568], [375, 667]]) test(`3. ${w}×${h}: las teclas del monto están a la vista al registrar y la hoja no salta al tocarlas`, async () => {
  const p = await abre(w, h, { hasTouch: true }); await guia(p, "gasto"); A.ok(await p.evaluate(() => { const ok = document.querySelector(".a-ok").getBoundingClientRect().top; return [1, 5, 9].every((k) => document.querySelector(`.a-tec [data-k="${k}"]`).getBoundingClientRect().bottom <= ok); })); const baja = () => p.evaluate(() => { const e = document.querySelector(".a-hoja"); e.scrollTop = 999; return e.scrollTop; }), y = await baja(); await toca(p, "tecla", "0"); await toca(p, "tecla", "7"); A.equal(await p.evaluate(() => document.querySelector(".a-hoja").scrollTop), y); A.match(await p.innerText(".a-num"), /7/);
});

test("4. los avisos se describen con sus condiciones, sin prometer de más", async () => {
  const p = await abre(), t = (await p.evaluate(() => document.body.textContent)).replace(/\s+/g, " "); A.doesNotMatch(t, /con aviso el día que tocan/i);
  const r = await p.evaluate(() => [...document.querySelectorAll("details")].find((d) => /avisa/i.test(d.querySelector("summary").textContent))?.textContent || ""); for (const x of [/sincroniz/i, /permiso/i, /iPhone/, /instal/i, /no (está|es) parte de la demostración/i]) A.match(r, x);
  const f = fs.readFileSync(path.join(R, "index.html"), "utf8"); A.match(f, /En iPhone los avisos funcionan con la app instalada/); A.match(f, /Entra con tu cuenta en Sincronizar para que lleguen con la app cerrada/);   // si la app cambia sus condiciones, hay que volver a mirar este texto
});

test("5. mensajes: entiende el monto exacto y la cuenta que se escribió", async () => {
  const p = await abre(); await guia(p, "chat"); const di = async (t) => { await p.fill("#dMsj", t); await p.press("#dMsj", "Enter"); return p.innerText("#app .a-chat p:last-child"); };
  for (const [t, r] of [["pagué 1,500 de alquiler", /^Listo\. Gasto: Alquiler, S\/ 1,500\.00, Yape\./], ["pagué 18 con Yape", /^Listo\. Gasto: Gasto, S\/ 18\.00, Yape\./], ["pagué 18, con yape", /^Listo\. Gasto: Gasto, S\/ 18\.00, Yape\./], ["pagué S/1,500.50 de alquiler con BCP", /Alquiler, S\/ 1,500\.50, BCP/], ["pagué 18.50 de menú.", /Menú, S\/ 18\.50, Yape/], ["cobré 1,200 en efectivo", /^Listo\. Ingreso: Ingreso, S\/ 1,200\.00, Efectivo/], ["pagué el sueldo de 500 con bcp", /^Listo\. Gasto: [^,]+, S\/ 500\.00, BCP/], ["pagué 18 esta mañana en el mercado con yape", /S\/ 18\.00, Yape/], ["menú 12", /Gasto: Menú, S\/ 12\.00, Yape/]]) A.match(await di(t), r, t);
  A.match(await di("menú 12"), /no indicaste la cuenta/i); A.doesNotMatch(await di("menú 12 con yape"), /no indicaste/i); A.deepEqual(p.mal, []);
});
test("5. mensajes: si hay duda pregunta y no registra nada", async () => {
  const p = await abre(); await guia(p, "chat"); const di = async (t) => { await p.fill("#dMsj", t); await p.press("#dMsj", "Enter"); return p.innerText("#app .a-chat p:last-child"); };
  for (const t of ["pagué 2 menús de 15", "pagué 15 de menú y 8 de taxi", "pagué 1.500 de alquiler", "pagué 1 500 de alquiler", "pagué 20 con plin", "pagué 20 con tarjeta", "pagué 20 dólares de streaming", "pasé 50 de BCP a Yape", "le presté 50 a Ana", "no pagué 18 de menú", "mañana pago 30 de luz", "¿puedo gastar 50?", "pagué 2 mil de alquiler", "taxi a las 3", "pagué -15 de taxi", "20% de descuento", "pagué 999999", "compré un 2x1", "compré 3 panes", "el 15 de enero pagué alquiler", "pagué dieciocho de menú", "hola"]) { const r = await di(t); A.doesNotMatch(r, /^Listo/, t); A.ok(r.length > 10, t); }
  A.equal(await total(p), "8,140.00"); A.equal(await p.locator("[data-paso=chat].ya").count(), 0);
});

for (const w of [320, 360, 390, 768, 1280]) test(`6. ${w} px: ninguna cifra ni botón se parte y nada se sale`, async () => {
  const p = await abre(w, 800); const mira = (sel) => p.$$eval(sel, (l) => l.filter((e) => e.offsetParent && (() => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.bottom / 6))).size > 1; })()).map((e) => e.textContent.trim()));
  A.deepEqual(await mira(".cab .b, .fila .b"), []); A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const g of ["analisis", "inicio"]) { await toca(p, "ver", g); A.deepEqual(await p.$$eval("#app .a-p b", (l) => l.filter((e) => { const c = e.closest(".a-p"), r = c.getBoundingClientRect(); return e.getBoundingClientRect().right > r.right - parseFloat(getComputedStyle(c).paddingRight) + 1; }).map((e) => e.textContent)), [], g + ": invade el borde"); await toca(p, "ver", g); A.deepEqual(await mira(".a-tot b, .a-cu b, .a-pue b, .a-m > b, .a-anillo b"), [], g); A.deepEqual(await p.$$eval("#app .a-v *", (l) => { const c = document.querySelector("#app").getBoundingClientRect(); return l.filter((e) => e.getBoundingClientRect().right > c.right + 1).map((e) => e.className || e.tagName); }), [], g); }
});

test("7. teclado: se escribe el monto, Enter guarda, y 1,500 no se convierte en 1.50", async () => {
  const p = await abre(); await p.focus("[data-d=guia-gasto]"); await p.keyboard.press("Enter"); await p.keyboard.type("25"); await p.keyboard.press("Backspace"); await p.keyboard.type("7.50"); A.match(await p.innerText(".a-num"), /27\.50/); await p.keyboard.press("Enter"); A.match(await app(p), /8,112\.50/);
  await guia(p, "gasto"); await p.keyboard.type("1,500"); A.match(await app(p), /Te quedarían −S\/ 890\.50|Te quedarían −S\/ 891\.00/); await p.keyboard.press("Enter"); A.match(await app(p), /6,612\.50/);
  await guia(p, "gasto"); await p.keyboard.type("1.500"); A.equal(await p.isDisabled("#app [data-d=guarda]"), true); A.match(await p.innerText(".a-q"), /1,500\.00[\s\S]*1\.50/); await p.keyboard.press("Enter"); A.equal(await p.locator(".a-hoja").count(), 1); A.deepEqual(p.mal, []);
});
test("7. teclado: Tab se queda en la ventana abierta y al cerrarla el foco vuelve a donde estaba", async () => {
  const p = await abre(); for (const g of ["gasto", "voucher"]) { await p.focus(`[data-d=guia-${g}]`); await p.keyboard.press("Enter"); for (const k of ["Tab", "Shift+Tab"]) for (let i = 0; i < 28; i++) { await p.keyboard.press(k); A.ok(await p.evaluate(() => !!document.activeElement.closest(".a-hoja")), `${g} ${k} ${i}`); } A.equal(await p.getAttribute(".a-hoja", "aria-modal"), "true"); await p.keyboard.press("Escape"); A.equal(await p.locator(".a-hoja").count(), 0); A.equal(await p.evaluate(() => document.activeElement.dataset.d), "guia-" + g); }
  await p.focus("#app .mas-b"); await p.keyboard.press("Enter"); await p.keyboard.press("Escape"); A.match(await p.evaluate(() => document.activeElement.className), /mas-b/);
});

test("8. deshacer también actualiza la marca del paso", async () => {
  const p = await abre(), ya = (k) => p.evaluate((x) => document.querySelector(`[data-paso=${x}]`).classList.contains("ya"), k), gasta = async () => { await guia(p, "gasto"); await toca(p, "tecla", "5"); await toca(p, "guarda"); };
  await gasta(); A.equal(await ya("gasto"), true); await toca(p, "deshacer"); A.equal(await ya("gasto"), false); await gasta(); await gasta(); await toca(p, "deshacer"); A.equal(await ya("gasto"), true, "queda otro gasto registrado");
  await guia(p, "voucher"); await toca(p, "voucherok"); A.equal(await ya("voucher"), true); await toca(p, "deshacer"); A.equal(await ya("voucher"), false); A.equal(await ya("gasto"), true);
});

test("9. el calendario coincide con el protocolo de la beta", () => {
  const c = doc("CALENDARIO.md"), dia = (re) => { const l = c.split("\n").filter((x) => /^\| \d+ \|/.test(x) && re.test(x)); A.equal(l.length, 1, String(re)); return +/\d+/.exec(l[0])[0]; }, dias = [...c.matchAll(/^\| (\d+) \|/gm)].map((x) => +x[1]); A.deepEqual(dias, Array.from({ length: 37 }, (_, i) => i + 1));
  const ab = dia(/Abrir inscripciones/), ci = dia(/Cerrar inscripciones/), el = dia(/Elegir hasta 10/), em = dia(/Empieza la beta/), s1 = dia(/Cierre de la semana 1/), en = dia(/Enviar la encuesta 1/), re = dia(/Recordatorio único/); A.ok(ab < ci && ci < el && el < em, [ab, ci, el, em].join()); A.equal(s1 - em + 1, 7); A.ok(en <= re && en >= em); const fin = dia(/Termina la beta/); A.equal(fin - em + 1, 14); A.ok(dia(/Enviar el cierre y la encuesta final/) === fin && dia(/Decisión sobre la beta/) > dia(/Un solo aviso/)); A.equal(dia(/Empieza la semana 2/), em + 7); A.equal(dia(/Empiezan los cuatro días sin tareas/), em + 10); A.match(c, new RegExp(`del día ${em} al día ${fin}`));
  const lin = (n) => c.split("\n").find((x) => x.startsWith(`| ${n} |`)); A.match(lin(em), /BETA\.md#antes-de-empezar/); A.match(doc("BETA.md"), /^## Antes de empezar$/m);
});
test("10. los anuncios se comparan por clics, que es lo único que se registra", () => {
  const c = doc("CONTENIDO.md"), t = c.slice(c.indexOf("**Cómo probarlos.**")).split("\n\n")[0]; A.doesNotMatch(t, /consiga más visitas/i); A.match(t, /más clics/i); A.match(t, /no (cuenta|mide) visitas/i); A.match(doc("CALENDARIO.md"), /no cuenta visitas/);
});

// Decisiones del propietario: se revisan en la página y en todos los documentos
const PRECIO = "Hoy no hay planes a la venta y el programa beta es gratuito. Todavía no hay precios definidos.", DOCS = ["BETA.md", "CALENDARIO.md", "CONTENIDO.md", "INFORME.md", "MARCA.md", "PRIVACIDAD.md", "TEXTOS-PENDIENTES.md", "fuente/piezas.js"];
const pagina = () => fs.readFileSync(path.join(R, "presentacion/index.html"), "utf8"), todo = () => [["index.html", pagina()], ...DOCS.map((n) => [n, doc(n)])], sin = (re) => { for (const [n, t] of todo()) A.equal(re.exec(t)?.[0], undefined, n); };
test("decisión 1: la beta dura dos semanas en todos los textos", () => {
  sin(/cuatro semanas|cuarta semana|semana [34]\b|28 días|día 4\d/i); for (const t of [pagina(), doc("BETA.md"), doc("CONTENIDO.md"), doc("fuente/piezas.js")]) A.match(t, /dos semanas/i);
  const f = [...doc("BETA.md").matchAll(/^\| (\d+) a (\d+)\. /gm)].map((x) => [+x[1], +x[2]]); A.equal(f[0][0], 1); A.equal(f.at(-1)[1], 14); f.slice(1).forEach((x, i) => A.equal(x[0], f[i][1] + 1));
});
test("decisión 2: el precio se responde igual y solo describe el presente", () => {
  A.ok(pagina().includes(PRECIO) && doc("CONTENIDO.md").includes(PRECIO) && doc("TEXTOS-PENDIENTES.md").includes(PRECIO)); sin(/antes de cobrar|lo anunciaremos|avisaré las condiciones|habrá planes|si más adelante hay planes/i);
});
test("decisión 3: el DNI se menciona solo para la beta", () => {
  A.match(pagina(), /Para probar la beta<\/b> no te pedimos DNI/); A.match(doc("CONTENIDO.md"), /para probar la beta no te pedimos tu DNI/); sin(/ni tu DNI|no se pide nunca|te pide esos datos|no te pediremos/i);
});
test("decisión 4: se ofrece descargar un respaldo y nunca borrar", () => {
  A.match(pagina(), /cuando quieras y descargar un respaldo de tus datos/); A.match(doc("BETA.md"), /Puedes seguir usando CAJA o descargar tus datos/);
  sin(/borremos|borraré|borramos|borro tu|se borra al|llevarte tus datos|✋/i); A.doesNotMatch(pagina() + doc("CONTENIDO.md") + doc("BETA.md"), /borrar|elimin/i);
});
test("los enlaces entre documentos llevan a archivos y secciones que existen", () => {
  const ancla = (t) => [...t.matchAll(/^#+ (.+)$/gm)].map((x) => x[1].toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replace(/ /g, "-"));
  for (const n of DOCS.filter((x) => x.endsWith(".md"))) for (const [, a, h] of doc(n).matchAll(/\]\((?!https?:)([^)#]*)(?:#([^)]+))?\)/g)) { const f = path.join(R, "docs/prelanzamiento", a || n); A.ok(fs.existsSync(f), n + " → " + a); if (h) A.ok(ancla(fs.readFileSync(f, "utf8")).includes(h), n + " → #" + h); }
});
