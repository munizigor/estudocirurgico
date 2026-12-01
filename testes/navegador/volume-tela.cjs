// Tempo da primeira tela (só as listas do dia) e do cálculo completo, a frio, no Chromium com a CPU limitada.
// Cada medição abre uma página nova, para a primeira vez ser de verdade a primeira.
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
  const nav = await chromium.launch();
  const medir = async (quando) => {
    const ctx = await nav.newContext(); const p = await ctx.newPage();
    await p.goto("http://127.0.0.1:" + srv.address().port + "/testes/navegador/volume.html");
    const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: fator });
    const ms = await p.evaluate(async (q) => {
      const { montarDiarioDeVolume } = await import("/testes/navegador/volume-modulo.mjs");
      const nucleo = await import("/js/nucleo/index.js");
      const d = montarDiarioDeVolume();
      const a = performance.now();
      if (q === "tela") nucleo.calcularHoje(d, "2027-02-08", { concursoId: "c1" });
      else nucleo.calcularTudo(d, "2027-02-08", { concursoId: "c1" });
      return performance.now() - a;
    }, quando);
    await ctx.close();
    return ms;
  };
  for (const [rotulo, q] of [["primeira tela (listas do dia)", "tela"], ["cálculo completo", "tudo"]]) {
    const t = []; for (let i = 0; i < 5; i++) t.push(await medir(q));
    t.sort((a, b) => a - b);
    console.log(`CPU ${fator}x, a frio, ${rotulo}: mediana ${t[2].toFixed(0)} ms (de ${t[0].toFixed(0)} a ${t[4].toFixed(0)} ms)`);
  }
  await nav.close(); srv.close();
});
