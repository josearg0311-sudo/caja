// node --test pruebas/publicar.test.js      Ejecuta los pasos reales de publicar.yml contra un repositorio local: con la política inválida no se publica y la versión anterior queda intacta
const { test } = require("node:test"), A = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const R = path.join(__dirname, ".."), Y = fs.readFileSync(path.join(R, ".github/workflows/publicar.yml"), "utf8");
const pasos = Y.slice(Y.indexOf("    steps:")).split(/^ {6}- /m).slice(1).map((x) => { const m = x.match(/^ *run: (\|\n)?([\s\S]*)$/m); return { x, run: m && (m[1] ? m[2].replace(/^ {10}/gm, "") : m[2].split("\n")[0]) }; });
const sh = (c, a, cwd, env) => { const r = spawnSync(c, a, { cwd, encoding: "utf8", env: { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1", GITHUB_SHA: "abcdef0123", ...env } }); return { ok: r.status === 0, t: r.stdout + r.stderr }; };
function publica(cambia, orden = pasos) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "caja-pub-")), D = path.join(T, "web.git"), W = path.join(T, "copia"), g = (...a) => { const r = sh("git", ["-c", "user.name=p", "-c", "user.email=p@prueba.pe", ...a], W); A.ok(r.ok, a[0] + ": " + r.t); return r.t.trim(); };
  try {
    fs.mkdirSync(W); A.ok(sh("git", ["init", "-q", "--bare", D], T).ok); for (const f of sh("git", ["ls-files", "-co", "--exclude-standard", "-z"], R).t.split("\0")) if (f && fs.existsSync(path.join(R, f))) { fs.mkdirSync(path.dirname(path.join(W, f)), { recursive: true }); fs.copyFileSync(path.join(R, f), path.join(W, f)); }
    g("init", "-q", "-b", "gh-pages"); g("commit", "-q", "--allow-empty", "-m", "version anterior"); g("push", "-q", D, "gh-pages"); const antes = g("ls-remote", D, "gh-pages"); g("checkout", "-q", "--orphan", "main");
    if (cambia) cambia((f, h) => { const p = path.join(W, f), a = fs.readFileSync(p, "utf8"), n = h(a); A.notEqual(n, a, "el cambio de la prueba no se aplicó"); fs.writeFileSync(p, n); }, W); g("add", "-A"); g("commit", "-q", "-m", "nueva");
    let n = 0, log = "", ok = true; for (const p of orden) { if (!p.run) continue; const r = p.run.replace(/"https:\/\/x-access-token:[^"]*"/, `"${D}"`); A.doesNotMatch(r, /https?:|\$\{\{/, "la prueba nunca sale a internet"); n++; const o = sh("bash", ["-e", "-c", r], W); log += o.t; if (!o.ok) { ok = false; break; } }
    const ahora = g("ls-remote", D, "gh-pages"); return { ok, n, log, intacta: ahora === antes, sitio: ahora === antes ? [] : sh("git", ["--git-dir", D, "ls-tree", "-r", "--name-only", "gh-pages"], T).t.split("\n") };
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
}
const IX = "index.html", META = /<meta http-equiv="Content-Security-Policy"[^>]*>/;
const MALAS = {
  "un script cambiado sin renovar las huellas": (e) => e(IX, (t) => t.replace("<script>", "<script> ")),
  "el script cambiado y además sin 'wasm-unsafe-eval'": (e) => e(IX, (t) => t.replace(" 'wasm-unsafe-eval'", "").replace("<script>", "<script> ")),
  "una huella de menos": (e) => e(IX, (t) => t.replace(/ 'sha256-[^']+'/, "")),
  "una huella de más": (e) => e(IX, (t) => t.replace(/ ('sha256-[^']+')/, " $1 'sha256-AAAA'")),
  "index.html sin política": (e) => e(IX, (t) => t.replace(META, "")),
  "la política comentada": (e) => e(IX, (t) => t.replace(META, "<!--$&-->")),
  "la política vacía": (e) => e(IX, (t) => t.replace(META, '<meta http-equiv="Content-Security-Policy" content="">')),
  "dos políticas": (e) => e(IX, (t) => t.replace(META, "$&$&")),
  "la política después de los scripts": (e) => e(IX, (t) => { const m = t.match(META)[0]; return t.replace(m, "").replace("</body>", () => m + "</body>"); }),
  "'unsafe-inline' en los scripts": (e) => e(IX, (t) => t.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")),
  "una CDN en los scripts": (e) => e(IX, (t) => t.replace("script-src 'self'", "script-src 'self' https://cdn.jsdelivr.net")),
  "default-src abierto": (e) => e(IX, (t) => t.replace("default-src 'none'", "default-src *")),
  "un script externo nuevo": (e) => e(IX, (t) => t.replace("<script>", '<script src="https://cdn.jsdelivr.net/x.js"></script><script>')),
  "un script incrustado con atributos": (e) => e(IX, (t) => t.replace("<script>", "<script defer>1</script><script>")),
  "conoce.html sin política": (e) => e("conoce.html", (t) => t.replace(META, "")),
  "falta pruebas/csp.js": (e, W) => fs.rmSync(path.join(W, "pruebas/csp.js")), "falta la carpeta de pruebas": (e, W) => fs.rmSync(path.join(W, "pruebas"), { recursive: true }), "falta index.html": (e, W) => fs.rmSync(path.join(W, IX)),
};
test("el workflow comprueba antes de publicar, sin secretos ni permisos nuevos, y solo publica desde main", () => {
  const i = pasos.findIndex((p) => p.run === "node pruebas/csp.js --revisa"), j = pasos.findIndex((p) => /git push/.test(p.run || "")); A.ok(i > 0 && j > i); A.match(pasos[0].x, /actions\/checkout/); A.doesNotMatch(pasos[i].x, /secrets|token|\benv:|\bif:|continue-on-error/); A.doesNotMatch(Y, /continue-on-error|always\(\)|failure\(\)/);
  A.match(Y, /push:\n {4}branches: \[main\]\n/); A.match(Y, /\npermissions:\n {2}contents: write\n\w/);
});
test("política válida, en una copia limpia: se publica, y sin pruebas ni documentos", () => { const r = publica(); A.ok(r.ok, r.log); A.equal(r.intacta, false); for (const f of ["index.html", "conoce.html", "sw.js", "lib/jspdf.umd.min.js"]) A.ok(r.sitio.includes(f), f); A.ok(!r.sitio.some((f) => /^(pruebas|docs|\.github)\//.test(f))); });
for (const [n, c] of Object.entries(MALAS)) test(`${n}: no se publica y la versión anterior queda intacta`, () => { const r = publica(c); A.equal(r.ok, false); A.equal(r.n, 1, "se detiene en la comprobación, sin llegar al paso de publicar"); A.ok(r.intacta); });
test("sin el paso nuevo, esa misma versión rota sí se habría publicado", () => { const r = publica(MALAS["un script cambiado sin renovar las huellas"], pasos.filter((p) => !/--revisa/.test(p.run || ""))); A.ok(r.ok, r.log); A.equal(r.intacta, false); });
