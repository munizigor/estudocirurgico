// Mede o recálculo completo no Chromium, com a CPU limitada para imitar um celular intermediário.
// Uso: node testes/navegador/volume.cjs [fator]   (o padrão é 4, o mesmo fator que o Lighthouse usa para celular intermediário)

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const RAIZ = path.resolve(__dirname, "../..");
const fator = Number(process.argv[2] || 4);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json" };

const servidor = http.createServer((req, res) => {
  const arquivo = path.join(RAIZ, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!arquivo.startsWith(RAIZ) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TIPOS[path.extname(arquivo)] || "text/plain", "Cache-Control": "no-store" });
  fs.createReadStream(arquivo).pipe(res);
});

servidor.listen(0, "127.0.0.1", async () => {
  const base = "http://127.0.0.1:" + servidor.address().port;
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  await pagina.goto(base + "/testes/navegador/volume.html");
  const cdp = await pagina.context().newCDPSession(pagina);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: fator });
  const r = await pagina.evaluate(async () => {
    const { montarDiarioDeVolume, medir } = await import("/testes/navegador/volume-modulo.mjs");
    return medir(montarDiarioDeVolume());
  });
  const LIMITE = 200;
  console.log(`CPU limitada a ${fator}x, recálculo completo (20 mil tentativas e 3 mil sessões), limite de ${LIMITE} ms:`);
  console.log("  primeira vez, sem aquecimento: " + r.fria.toFixed(0) + " ms " + (r.fria < LIMITE ? "(dentro do limite)" : "(ACIMA do limite)"));
  console.log("  aquecido, mediana de " + r.rodadas + " rodadas: " + r.mediana.toFixed(0) + " ms " + (r.mediana < LIMITE ? "(dentro do limite)" : "(ACIMA do limite)") + ", pior " + r.pior.toFixed(0) + " ms");
  await navegador.close();
  servidor.close();
  process.exit(r.fria < LIMITE && r.mediana < LIMITE ? 0 : 1);
});
