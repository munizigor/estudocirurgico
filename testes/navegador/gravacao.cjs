// Mede, no Chromium com a CPU limitada, quanto custa guardar uma mudança num diário grande (20 mil tentativas):
// pelo caminho da página atual (gravar o estado inteiro) e pelo da tela nova (registrar uma entidade).
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const { chromium } = require("playwright");
const RAIZ = path.resolve(__dirname, "../..");
const fator = Number(process.argv[2] || 4);
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x").pathname;
  const f = path.join(RAIZ, decodeURIComponent(u === "/" ? "/testes/navegador/volume.html" : u));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html" : f.endsWith(".json") ? "application/json" : "text/javascript", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
});
srv.listen(0, "127.0.0.1", async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext(); const p = await ctx.newPage();
  await p.goto("http://127.0.0.1:" + srv.address().port + "/");
  const r = await p.evaluate(async (fator) => {
    const { montarDiarioDeVolume } = await import("/testes/navegador/volume-modulo.mjs");
    const { abrirCaderno } = await import("/js/armazenamento/index.js");
    const n = await import("/js/nucleo/index.js");
    const d = montarDiarioDeVolume();
    // Só tentativas individuais, como a página atual enxerga, e sem as ligadas a sessões.
    const c = await abrirCaderno();
    await c.aplicar(d);
    const estado = c.estadoAtual();
    const cdp = null; void cdp;
    const mediana = (v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
    const tempo = async (f) => { const a = performance.now(); await f(); return performance.now() - a; };
    // Caminho da página atual: o estado inteiro volta a cada registro novo.
    const pagina = [];
    for (let i = 0; i < 7; i++) {
      estado.registros.push({ id: "novo" + i, criado: Date.now() + i, data: "2027-02-0" + (1 + (i % 7)), questao: "Q", ponto: "P" + i, marquei: "A", gabarito: "B", certeza: "duvida", causa: "Esqueci", mudanca: "x" });
      pagina.push(await tempo(() => c.gravar(estado)));
    }
    // Caminho da tela nova: uma entidade por vez.
    const ponto = c.diario.pontos[0];
    const nova = [];
    for (let i = 0; i < 7; i++) {
      const t = n.novaTentativa({ data: "2027-02-05", pontoId: ponto.id, marquei: "A", gabarito: "B", certeza: "duvida", causa: "Esqueci", mudanca: "x" }, { id: "tn" + i, agora: Date.now() });
      nova.push(await tempo(() => c.registrar("tentativas", t)));
    }
    return { pagina: mediana(pagina), nova: mediana(nova), tentativas: c.diario.tentativas.length };
  }, fator);
  console.log(`Guardar uma mudança num diário de ${r.tentativas} tentativas, CPU em 1x (o tempo inclui a escrita no banco):`);
  console.log(`  pela página atual (gravar o estado inteiro): mediana ${r.pagina.toFixed(0)} ms`);
  console.log(`  pela tela nova (registrar uma entidade):     mediana ${r.nova.toFixed(0)} ms`);
  await nav.close(); srv.close();
});
