// node pruebas/capturas.js → conoce/*.webp: pantallas reales de CAJA con los datos de ejemplo. Repetir si cambia el diseño.
const C = require("./comun.js"), path = require("path"), fs = require("fs"), os = require("os"), { execFileSync } = require("child_process");
(async () => {
  const { s, u } = await C.servir(), b = await C.chromium.launch(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "caja-"));
  const p = await C.equipo(b, u, C.nube(), { escala: 2, hora: "2026-11-24T16:20:00" }); await p.click("[data-pasos=ver]"); await p.waitForTimeout(4500);
  await p.addStyleTag({ content: '.pan.pp,#installBtn{display:none!important}' });
  const foto = async (n) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(tmp, n + ".png") }); };
  await foto("inicio");
  await p.click('#tabbar [data-vista="movs"]'); await foto("historial");
  await p.click('#tabbar [data-vista="ana"]'); await foto("analisis");
  await p.click('#tabbar [data-vista="inicio"]'); await p.click('#home .ac4 [data-tk="out"]'); for (const k of "18.50") await p.click(`[data-tkk="${k}"]`); await foto("registrar");
  await b.close(); s.close();
  execFileSync("python3", ["-c", "import sys,glob,os\nfrom PIL import Image\nfor f in glob.glob(sys.argv[1]+'/*.png'): Image.open(f).convert('RGB').save(os.path.join(sys.argv[2],os.path.basename(f)[:-4]+'.webp'),quality=82)", tmp, path.join(__dirname, "../conoce")]);
})();
