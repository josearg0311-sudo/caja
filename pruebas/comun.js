// Servidor estático, Supabase falso y servicio de licencias falso. Todo con datos inventados; no sale a internet.
const http = require("http"), fs = require("fs"), path = require("path"), { webcrypto: wc } = require("crypto"), { chromium } = require("playwright");
const CSP = require("./csp.js"), ROOT = path.join(__dirname, ".."), T = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".gz": "application/gzip" };
// cambios: { "/sw.js": (texto) => texto } simula una versión nueva publicada
const servir = (cambios = {}) => new Promise((ok) => { const s = http.createServer((q, a) => { let p = path.normalize(decodeURIComponent(q.url.split("?")[0])); if (p.endsWith("/")) p += "index.html"; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { a.writeHead(404); return a.end(); } a.writeHead(200, { "content-type": T[path.extname(p)] || "application/octet-stream" }); a.end(cambios[p] ? (p === "/index.html" ? CSP.firma : (x) => x)(cambios[p](d.toString())) : d); }); }).listen(0, "127.0.0.1", () => ok({ s, u: `http://localhost:${s.address().port}/` })); });
const b64 = (x) => Buffer.from(x).toString("base64url");
async function llave(kid) { const k = await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]); const j = await wc.subtle.exportKey("jwk", k.publicKey); return { priv: k.privateKey, pub: { kid, x: j.x, y: j.y } }; }
async function firmar(k, c, cab = {}) { const a = b64(JSON.stringify({ alg: "ES256", kid: k.pub.kid, ...cab })) + "." + b64(JSON.stringify(c)); return a + "." + b64(Buffer.from(await wc.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k.priv, Buffer.from(a)))); }
const ya = () => Math.floor(Date.now() / 1000);
const claims = (uid, o = {}) => ({ iss: "saas-core", aud: "caja", sub: uid, estado: "active", acceso: "total", periodo: "mensual", periodo_fin: ya() + 20 * 86400, iat: ya(), exp: ya() + 72 * 3600, ...o });
function nube() {
  const filas = {}, est = { lic: null, pedidos: [], filas, exige: null };
  est.ruta = async (route) => {
    const q = route.request(), u = new URL(q.url()), J = (st, b) => route.fulfill({ status: st, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, contentType: "application/json", body: JSON.stringify(b) });
    if (q.method() === "OPTIONS") return J(200, {});
    est.pedidos.push(q.method() + " " + u.pathname + u.search);
    const mail = (q.headers().authorization || "").replace("Bearer T-", "");
    if (u.hostname === "licencias.test") return est.lic ? est.lic(J, u, "uid-" + mail, q) : route.abort();
    if (!u.hostname.endsWith("supabase.co")) return route.abort();
    if (/\/(token|signup)$/.test(u.pathname)) { const b = q.postDataJSON(), e = b.email || b.refresh_token.slice(2); return J(200, { access_token: "T-" + e, refresh_token: "R-" + e, expires_in: 3600, user: { id: "uid-" + e, email: e } }); }
    if (u.pathname.endsWith("/auth/v1/user")) { est.clave = [q.headers().authorization, q.postDataJSON().password]; return J(200, { email: "a@prueba.pe" }); }
    if (u.pathname.startsWith("/auth/")) return J(200, {});
    if (u.pathname.endsWith("/caja_datos")) {
      const id = "uid-" + mail; if (q.method() === "GET") return J(200, filas[id] ? [filas[id]] : []);
      if (est.exige && !est.exige(id)) return J(402, { code: "PT402", message: "licencia" });
      const b = q.postDataJSON(); if (q.method() === "PATCH" && filas[id].version !== +u.searchParams.get("version").slice(3)) return J(200, []);
      filas[id] = { datos: b.datos, version: b.version }; return J(200, [{ version: b.version }]);
    }
    return J(200, []);
  };
  return est;
}
async function equipo(b, u, n, { lic, sw = "block", ancho = 390, alto = 844, escala = 1, hora } = {}) {
  const c = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala, serviceWorkers: sw, locale: "es-PE" }); await c.route((x) => x.hostname !== "localhost", n.ruta);
  await c.addInitScript((l) => { try { sessionStorage.setItem("apertura", "1"); if (l) sessionStorage.setItem("caja-lic-dev", JSON.stringify(l)); } catch (e) {} }, lic || null);
  // licencias.test solo existe aquí: se agrega a la política servida igual que se agregaría el dominio real al activar las licencias
  if (lic && lic.url) await c.route((x) => x.hostname === "localhost" && x.pathname === "/", async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace("connect-src 'self'", "connect-src 'self' " + lic.url) }); });
  const p = await c.newPage(); p.setDefaultTimeout(6000); p.errores = []; p.dialogos = []; p.acepta = true;
  p.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) p.errores.push("CSP: " + m.text().slice(0, 300)); });
  p.on("pageerror", (e) => p.errores.push(e.message)); p.on("dialog", (d) => { p.dialogos.push(d.message()); p.acepta ? d.accept() : d.dismiss(); });
  if (hora) await p.clock.setFixedTime(new Date(hora));
  await p.goto(u); await p.waitForSelector("#home > *", { state: "attached" });
  p.menu = async (a) => { await p.waitForTimeout(300); await p.locator("#tabbar [data-action=mas]:visible, #plus:visible").first().click(); await p.click(`#sheet.open [data-action=${a}]`); await p.waitForTimeout(250); };
  p.entra = async (e) => { await p.menu("sincronizar"); await p.fill("#sbMail", e); await p.fill("#sbPass", "clave-de-prueba"); p.pregunto = ""; await p.click("#sbIn"); await p.responde(); await p.waitForTimeout(900); };
  // si hay datos sin cuenta, CAJA pregunta: p.mio = true los junta, false los guarda aparte. Termina cuando la página vuelve a cargar con sesión
  p.mio = true; p.responde = async () => { const fin = Date.now() + 15000; while (Date.now() < fin) { const e = await p.evaluate(() => { const t = document.getElementById("sbDeT"); if (t) return document.getElementById("sbDe").innerText; return localStorage.getItem("caja-supa") && !document.getElementById("sbIn") && document.querySelector("#home > *") ? "dentro" : ""; }).catch(() => ""); if (e === "dentro") return; if (e) { p.pregunto = e; await p.click(p.mio ? "#sbMios" : "#sbAparte"); } await p.waitForTimeout(80); } throw new Error("no entró: " + (await p.innerText("#codeMsg").catch(() => ""))); };
  p.sale = async () => { await p.menu("sincronizar"); await Promise.all([p.waitForEvent("load", { timeout: 15000 }), p.click("#sbOut", { timeout: 9000 })]); await p.waitForTimeout(500); };
  p.cuenta = async (n, m) => { await p.click("[data-pasos=crear]"); await p.click(`[data-prn="${n}"]`); await p.fill("#prSal", String(m)); await p.click("#prOk"); await p.waitForTimeout(400); };
  p.gasto = async (m, d) => { await p.click('#home .ac4 [data-tk="out"]'); for (const k of String(m)) await p.click(`[data-tkk="${k}"]`); await p.fill("#tkN", d); await p.click("#tkOk"); await p.click('[data-tks="Comida"]'); await p.waitForTimeout(400); };
  p.local = () => p.evaluate(() => localStorage.getItem("caja-v5") || "");
  return p;
}
module.exports = { servir, chromium, llave, firmar, claims, ya, nube, equipo };
