// Tres tamaños, página pública, accesibilidad (axe-core) y actualización de la PWA.
const { test, before, after } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), C = require("./comun.js");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"), TAM = [["móvil", 390, 844], ["tablet", 820, 1180], ["escritorio", 1440, 900]], FOTOS = process.env.FOTOS;
let s, u, b; before(async () => { ({ s, u } = await C.servir()); b = await C.chromium.launch(); }); after(async () => { await b.close(); s.close(); });
const desborde = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const foto = (p, n) => (FOTOS ? p.screenshot({ path: `${FOTOS}/${n}.png` }) : null);
const graves = async (p) => { await p.waitForTimeout(600); await p.evaluate(AXE); return p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] })).violations.filter((v) => ["critical", "serious"].includes(v.impact)).map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ") + (n.any[0] && n.any[0].data && n.any[0].data.contrastRatio ? " " + n.any[0].data.contrastRatio : "")).join(" | ")}`)); };

test("pantallas", { concurrency: 4 }, async (t) => {
  const P = [], caso = (n, f) => P.push(t.test(n, f));
  for (const [n, ancho, alto] of TAM) {
    caso(`app en ${n}: alta, gasto, secciones, sesión`, async () => {
      const p = await C.equipo(b, u, C.nube(), { ancho, alto }); await foto(p, n + "-0"); await p.cuenta("Yape", 100); await p.gasto(20, "pan"); await foto(p, n + "-1");
      for (const v of ["movs", "ana", "inicio"]) { await p.click(`#tabbar [data-vista="${v}"]`); await p.waitForTimeout(250); A.ok((await desborde(p)) <= 0, v); await foto(p, `${n}-${v}`); }
      await p.menu("cuenta"); await foto(p, n + "-cuenta"); const c = await p.locator("#sheet").boundingBox(); A.ok(c.x >= 0 && c.x + c.width <= ancho && c.y >= 0, "la hoja cabe"); await p.click("#sheetX"); await p.waitForTimeout(300);
      await p.entra("a@prueba.pe"); A.match(await p.innerText("#home"), /pan/i); await p.sale(); A.match(await p.innerText("#home"), /Bienvenido/); A.doesNotMatch(await p.innerText("#home"), /pan/i); A.ok((await desborde(p)) <= 0); A.deepEqual(p.errores, []);
    });
    caso(`conoce.html en ${n}`, async () => {
      const p = await b.newPage({ viewport: { width: ancho, height: alto } }); await p.goto(u + "conoce.html"); A.ok((await desborde(p)) <= 0);
      const r = await p.evaluate(async () => { const im = [...document.images]; im.forEach((i) => (i.loading = "eager")); await Promise.all(im.map((i) => i.decode().catch(() => 0))); return { rotas: im.filter((i) => !i.naturalWidth).length, sinAlt: im.filter((i) => !i.hasAttribute("alt")).length, chicos: [...document.querySelectorAll("a.b, .marca, summary")].filter((x) => x.getBoundingClientRect().height < 44).length, enlaces: [...document.links].map((a) => a.href) }; });
      A.deepEqual([r.rotas, r.sinAlt, r.chicos], [0, 0, 0]);
      for (const h of new Set(r.enlaces)) { const x = new URL(h); A.equal(x.host, new URL(u).host, h); A.equal((await p.request.get(h)).status(), 200, h); if (x.hash) A.ok(await p.locator(x.hash).count(), h); }
      A.deepEqual(await graves(p), []); await p.close();
    });
  }
  caso("conoce.html con teclado, y sus botones llevan a donde dicen", async () => {
    const p = await C.equipo(b, u, C.nube()); await p.goto(u + "conoce.html"); await p.keyboard.press("Tab"); A.equal(await p.evaluate(() => document.activeElement.className), "saltar");
    await p.click("text=Probar con datos de ejemplo"); await p.waitForTimeout(1500); A.match(await p.innerText("#home"), /datos de ejemplo/);
    await p.goto(u + "conoce.html"); await p.click("text=¿Puedo usar dólares?"); A.ok(await p.locator("details[open]").count()); await p.goto(u); await p.menu("cuenta"); await p.click("text=Preguntas frecuentes y ayuda"); await p.waitForURL(/conoce\.html#preguntas/);
  });
  for (const tema of ["oscuro", "claro"]) caso(`accesibilidad de lo nuevo en la app (${tema})`, async () => {
    const p = await C.equipo(b, u, C.nube()); await p.evaluate((x) => localStorage.setItem("caja-tema", x), tema); await p.reload(); await p.waitForTimeout(1600);
    const mal = {}; const mira = async (k, sel) => { await p.waitForTimeout(500); await foto(p, `${tema}-${k}`); await p.evaluate(AXE); const v = await p.evaluate(async (q) => (await axe.run(q, { runOnly: ["wcag2a", "wcag2aa"] })).violations.filter((x) => ["critical", "serious"].includes(x.impact)).map((x) => x.id + ": " + x.nodes.slice(0, 5).map((n) => n.target.join(" ") + " " + ((n.any[0] && n.any[0].data && n.any[0].data.contrastRatio) || "")).join(" | ")), sel); if (v.length) mal[k] = v; };
    await mira("bienvenida", "#home"); await p.click("[data-pasos=crear]"); await mira("primera", "#sheet"); await p.click("#sheetX"); await p.waitForTimeout(300); await p.cuenta("Yape", 100); await p.waitForTimeout(3500); await mira("pasos", "#home .pp"); await p.menu("cuenta"); await mira("cuenta", "#sheet");
    A.deepEqual(mal, {});
  });
  caso("versión nueva: avisa, actualiza, borra la caché vieja y conserva los datos", async () => {
    let nueva = false; const k = await C.servir({ "/sw.js": (x) => (nueva ? x.replace(/"caja-v\d+"/, '"caja-v999"') : x), "/index.html": (x) => (nueva ? x.replace("<title>CAJA", "<title>NUEVA") : x) });
    try {
      const p = await C.equipo(b, k.u, C.nube(), { sw: "allow" }); await p.evaluate(() => navigator.serviceWorker.ready); await p.cuenta("Yape", 77); await p.reload(); await p.waitForTimeout(600);
      nueva = true; await p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()); await p.waitForSelector("#swUpd"); A.match(await p.innerText("#swUpd"), /versión nueva/);
      await p.click("#swUpd button"); await p.waitForFunction(() => document.title === "NUEVA", null, { timeout: 8000 }); await p.waitForTimeout(900);
      A.deepEqual(await p.evaluate(async () => (await caches.keys()).filter((x) => !/ocr/.test(x))), ["caja-v999"]); A.match(await p.innerText("#home"), /77/);
      await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(700); A.equal(await p.title(), "NUEVA"); A.match(await p.innerText("#home"), /77/);
    } finally { k.s.closeAllConnections(); k.s.close(); }
  });
  caso("registro que exige confirmar el correo", async () => {
    const n = C.nube(), r = n.ruta; n.ruta = async (x) => (/\/signup/.test(x.request().url()) && x.request().method() === "POST" ? x.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: '{"id":"x"}' }) : r(x));
    const p = await C.equipo(b, u, n); await p.cuenta("Yape", 5); await p.menu("sincronizar"); await p.fill("#sbMail", "nuevo@prueba.pe"); await p.fill("#sbPass", "clave-de-prueba"); await p.click("#sbUp"); await p.waitForTimeout(500); A.match(await p.innerText("#codeMsg"), /confirmar la cuenta/); A.equal(await p.evaluate(() => localStorage.getItem("caja-supa")), null);
    await p.goto("about:blank"); await p.goto(u + "#access_token=TOK&type=signup"); await p.waitForSelector("#sbMail"); await p.waitForTimeout(300); A.match(await p.innerText("#codeMsg"), /Correo confirmado/); A.equal(await p.evaluate(() => localStorage.getItem("caja-supa")), null, "el enlace no inicia sesión solo");
    await p.goto("about:blank"); await p.goto(u + "#error=access_denied&error_code=otp_expired"); await p.waitForSelector("#toast:not([hidden])"); A.match(await p.innerText("#toast"), /venció/);
  });
  await Promise.all(P);
});
