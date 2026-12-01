// Tempo de cada fase do recálculo no Chromium, com a CPU limitada. Serve para achar onde otimizar.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const { chromium } = require("playwright");
const RAIZ = path.resolve(__dirname, "../..");
const fator = Number(process.argv[2] || 4);
const srv = http.createServer((req, res) => {
  const f = path.join(RAIZ, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : "text/javascript", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
});
srv.listen(0, "127.0.0.1", async () => {
  const nav = await chromium.launch(); const p = await nav.newPage();
  await p.goto("http://127.0.0.1:" + srv.address().port + "/testes/navegador/volume.html");
  const cdp = await p.context().newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: fator });
  const r = await p.evaluate(async () => {
    const { montarDiarioDeVolume } = await import("/testes/navegador/volume-modulo.mjs");
    const { criarContexto } = await import("/js/nucleo/contexto.js");
    const { prepararBase, calcularIndicadores } = await import("/js/nucleo/indicadores.js");
    const { calcularHoje } = await import("/js/nucleo/fila.js");
    const { calcularCausaDominante, calcularLeituraDaSemana } = await import("/js/nucleo/prescricao.js");
    const { tentativasPorPonto } = await import("/js/nucleo/agenda.js");
    const d = montarDiarioDeVolume(); const hoje = "2027-02-08"; const saida = [];
    const t = (nome, f) => { const a = performance.now(); const x = f(); saida.push([nome, performance.now() - a]); return x; };
    for (let k = 0; k < 2; k++) {
      saida.push(["--- rodada " + k, 0]);
      t("agrupar e ordenar", () => tentativasPorPonto(d));
      const ctx = t("contexto (inclui agrupar)", () => criarContexto(d, hoje, { concursoId: "c1" }));
      const base = t("base de totais", () => prepararBase(ctx, {}));
      const ind = t("indicadores", () => calcularIndicadores(d, hoje, { ctx, base }));
      t("listas do dia", () => calcularHoje(d, hoje, { ctx }));
      const cd = t("causa dominante", () => calcularCausaDominante(ctx));
      t("leitura da semana", () => calcularLeituraDaSemana(ctx, ind, cd));
    }
    return saida;
  });
  console.log("CPU " + fator + "x");
  for (const [n, ms] of r) console.log(n.startsWith("---") ? n : "  " + n.padEnd(28) + ms.toFixed(0).padStart(5) + " ms");
  await nav.close(); srv.close();
});
