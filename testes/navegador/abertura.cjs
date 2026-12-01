// Tempo da abertura do caderno de verdade (a página, o banco e o primeiro desenho da tela do dia), no Chromium com a CPU limitada.
// O diário é o do cenário de volume: 2 mil pontos, 20 mil tentativas e 3 mil sessões, já guardado no IndexedDB.
// Mede do início da navegação até a tela do dia desenhada, e separa a leitura do banco do cálculo e do desenho.
// Uso: node testes/navegador/abertura.cjs 4
const { chromium, devices } = require("playwright");
const { servir, novaPagina } = require("./apoio.cjs");
const fator = Number(process.argv[2] || 4);

(async () => {
  const servidor = await servir();
  const base = "http://127.0.0.1:" + servidor.address().port;
  const nav = await chromium.launch();
  for (const volume of [false, true]) {
    const ctx = await nav.newContext({ ...devices["Pixel 7"] });
    const p = await novaPagina(ctx, base);
    await p.evaluate(async (grande) => {
      const app = window.cadernoApp;
      if (grande) {
        const { montarDiarioDeVolume } = await import("/testes/navegador/volume-modulo.mjs");
        const d = montarDiarioDeVolume();
        d.concursos[0].dataProva = null;
        await app.caderno.aplicar(d);
        await app.caderno.definirConcursoAtivo("c1");
      } else {
        await app.caderno.criarConcursoDoModelo("pmdf-cfp-2023");
      }
    }, volume);
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: fator });
    const tempos = [];
    for (let i = 0; i < 5; i++) {
      await p.goto(base + "/caderno/#hoje");
      await p.reload();
      await p.waitForFunction(() => performance.getEntriesByName("caderno-primeiro-desenho").length > 0);
      tempos.push(await p.evaluate(() => {
        const m = (n) => performance.getEntriesByName(n)[0].startTime;
        const modulo = performance.getEntriesByType("resource").filter((r) => /\/js\//.test(r.name) && r.startTime < m("caderno-aberto")).reduce((x, r) => Math.max(x, r.responseEnd), 0);
        return { total: m("caderno-primeiro-desenho"), arquivos: modulo, banco: m("caderno-aberto") - modulo, desenho: m("caderno-primeiro-desenho") - m("caderno-aberto") };
      }));
    }
    tempos.sort((a, b) => a.total - b.total);
    const t = tempos[2];
    console.log(`CPU ${fator}x, ${volume ? "diário de volume (20 mil tentativas)" : "diário de quem começou agora"}: primeiro desenho em ${t.total.toFixed(0)} ms (mediana de 5). Arquivos ${t.arquivos.toFixed(0)} ms, abrir e ler o banco ${t.banco.toFixed(0)} ms, calcular e desenhar a tela do dia ${t.desenho.toFixed(0)} ms.`);
    await ctx.close();
  }
  await nav.close();
  servidor.close();
})();
