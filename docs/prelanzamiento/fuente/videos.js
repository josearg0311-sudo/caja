// node docs/prelanzamiento/fuente/videos.js → videos/*.mp4, 1080×1920, sin sonido. Graba la demostración de presentacion/ (datos ficticios). Necesita ffmpeg.
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path"), { execFile } = require("child_process"), { chromium } = require("playwright"), R = path.join(__dirname, "../../.."), O = path.join(__dirname, "../videos");
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" }, toca = (d, k) => `#app [data-d="${d}"]${k ? `[data-k="${k}"]` : ""}`;
const V = {   // cada paso: [segundos, subtítulo (null = el mismo), selector que se toca, texto que se escribe]
  "tiktok-1-cuanto-puedo-gastar": [[2.6, "¿Cuánto puedo gastar hoy?"], [2.4, "CAJA lo calcula con tu presupuesto"], [1.6, "Almuerzas. Lo anotas.", toca("gasto")], [.45, null, toca("tecla", "1")], [.45, null, toca("tecla", "8")], [.45, null, toca("tecla", ".")], [.45, null, toca("tecla", "5")], [1.8, "Antes de guardar, ves cuánto te queda"], [3.2, "Y la respuesta cambia al momento", toca("guarda")], [3.4, "¿En qué se fue el mes?", toca("ver", "analisis")], [2.6, "Prueba la demostración"]],
  "tiktok-2-voucher": [[2.4, "Pagaste y te quedó el voucher"], [1.4, "Ábrelo en CAJA", toca("voucher")], [3.4, "CAJA propone monto, destino y cuenta"], [2.6, "Tú revisas y corriges"], [3.4, "Registrado. Y te avisa si hoy te pasaste", toca("voucherok")], [3, "Después lo encuentras buscando", toca("ver", "historial")], [2, null, "#dBusca", "botica"], [2.6, "Prueba la demostración"]],
  "tiktok-3-mensaje": [[2.4, "Anotar gastos da flojera"], [1.6, "¿Y si fuera como mandar un mensaje?", toca("ver", "chat")], [2.6, null, "#dMsj", "pagué 18 de menú con Yape"], [3.2, "Entiende el monto y la cuenta", "#app .a-esc button"], [2.4, "También lo que te entra", "#dMsj", "cobré 50 por una clase"], [3.2, null, "#app .a-esc button"], [3, "Todo suma en tu resumen", toca("ver", "inicio")], [2.6, "Prueba la demostración"]],
};
(async () => {
  const s = http.createServer((q, a) => { const p = path.normalize(decodeURIComponent(q.url.split("?")[0])); fs.readFile(path.join(R, p.endsWith("/") ? p + "index.html" : p), (e, d) => { a.writeHead(e ? 404 : 200, { "content-type": p.endsWith("/") ? T[".html"] : T[path.extname(p)] || "application/octet-stream" }); a.end(e ? "" : d); }); }); await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  const b = await chromium.launch(); fs.mkdirSync(O, { recursive: true });
  await Promise.all(Object.entries(V).map(async ([n, pasos]) => {
    const t = fs.mkdtempSync(path.join(os.tmpdir(), "caja-v-")), c = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, bypassCSP: true, reducedMotion: "reduce" }), p = await c.newPage(), L = []; await p.goto(`http://127.0.0.1:${s.address().port}/presentacion/`);
    await p.addStyleTag({ content: "body>*:not(#V){display:none!important}#V{position:fixed;inset:0;background:#071a11;padding:112px 62px 0}#V h1{font-size:38px;line-height:1.08;height:84px;text-align:center;display:grid;place-content:center}#V .app{height:640px;margin-top:20px}#V .a-av{display:none}#V p.z{position:absolute;left:0;right:0;bottom:84px;text-align:center;font-size:13px;max-width:none}#V i.d{position:absolute;width:44px;height:44px;border-radius:50%;background:rgb(247 230 184/.4);border:2px solid #f7e6b8;z-index:9;transform:translate(-50%,-50%)}" });
    await p.evaluate(() => { const v = document.createElement("div"); v.id = "V"; v.innerHTML = '<h1></h1><p class="z">Demostración con datos ficticios</p>'; v.insertBefore(document.getElementById("app"), v.lastChild); document.body.append(v); });
    const foto = async (seg) => { const f = path.join(t, L.length + ".png"); await p.screenshot({ path: f }); L.push(`file '${f}'\nduration ${seg}`); };
    for (const [seg, sub, q, txt] of pasos) {
      if (sub) await p.evaluate((x) => { document.querySelector("#V h1").textContent = x; }, sub);
      if (q && txt) { for (let i = 1; i <= txt.length; i++) { await p.fill(q, txt.slice(0, i)); await foto(.055); } await foto(Math.max(.4, seg - txt.length * .055)); continue; }
      if (q) { const r = await p.locator(q).first().boundingBox(); await p.evaluate(([x, y]) => { const i = document.createElement("i"); i.className = "d"; i.style.left = x + "px"; i.style.top = y + "px"; document.querySelector("#V").append(i); }, [r.x + r.width / 2, r.y + r.height / 2]); await foto(.22); await p.evaluate(() => document.querySelector("#V i.d").remove()); await p.locator(q).first().click(); }
      await foto(seg);
    }
    L.push(L[L.length - 1].split("\n")[0]); fs.writeFileSync(path.join(t, "l.txt"), L.join("\n"));
    await new Promise((ok, no) => execFile("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(t, "l.txt"), "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "21", "-movflags", "+faststart", path.join(O, n + ".mp4")], (e) => (e ? no(e) : ok()))); await c.close(); fs.rmSync(t, { recursive: true });
  }));
  await b.close(); s.close();
})();
