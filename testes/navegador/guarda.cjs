// Teste no navegador (Chromium): guarda dos dados, migração, cópia, uso sem rede e queda para o localStorage.
// Roda separado do npm test, porque precisa do Playwright e de um navegador: npm run teste:navegador
// Os fluxos de uso das telas (sessão, revisão, teto, leitura da semana) ficam em fluxos.cjs.

const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { servir, hoje, iso, REGISTROS_V1, pronto, vivas, esperarVivas, novaPagina, ir, comDiarioV1, escolherProva, preencherQuestao, registrarQuestao, lerBanco, corredor } = require("./apoio.cjs");

const { caso, fechar } = corredor();

// O texto da cópia, lido da tela da cópia.
async function textoDaCopia(p) {
  await ir(p, "#mais/copia");
  await p.click("#ver-texto summary");
  await p.waitForFunction(() => document.querySelector("#exp").value.length > 2);
  return p.inputValue("#exp");
}
async function trazerCopia(p, texto, esperado) {
  await ir(p, "#mais/copia");
  await p.evaluate(() => { for (const d of document.querySelectorAll("#tela details")) d.open = true; });
  await p.fill("#imp", texto);
  await p.click("#importar");
  await p.waitForFunction((r) => new RegExp(r).test(document.querySelector("#msg-imp").textContent), esperado.source);
  return p.innerText("#msg-imp");
}

(async () => {
  const servidor = await servir();
  const base = "http://127.0.0.1:" + servidor.address().port;
  const navegador = await chromium.launch();

  await caso("primeira visita: pede a escolha da prova e não grava nada no banco", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    assert.match(await p.innerText("#tela h1"), /Comece escolhendo a sua prova/);
    const banco = await lerBanco(p);
    assert.equal(banco.tentativas.length, 0);
    assert.equal(banco.concursos.length, 0);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o aluno novo escolhe o edital e vê o ponto de exemplo, que some no primeiro registro e nunca entra na cópia", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await escolherProva(p);
    assert.equal(await p.locator("#aviso-exemplo").isVisible(), true);
    assert.equal(await p.locator("#s-revisar .cartao").count(), 1);
    assert.equal(JSON.parse(await p.evaluate(() => window.cadernoApp.caderno.texto())).dados.tentativas.length, 0);
    await registrarQuestao(p, { ponto: "Meu primeiro ponto" });
    await ir(p, "#hoje");
    assert.equal(await p.locator("#aviso-exemplo").count(), 0);
    await p.reload();
    await pronto(p);
    const banco = await lerBanco(p);
    assert.equal(banco.tentativas.some((t) => t.exemplo), false);
    assert.equal(banco.pontos.some((t) => t.exemplo), false);
    assert.equal(banco.tentativas.length, 1);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("migra o diário da versão 1 sem alterar o localStorage e sem perder registro, e leva à classificação dos pontos", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    const texto = JSON.stringify({ v: 1, registros: REGISTROS_V1, ultimaCopia: null, exemplo: false });
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), texto);
    await p.reload();
    await pronto(p);
    await esperarVivas(p, 3);
    assert.match(await p.innerText("#veio-da-v1"), /3 questões em 2 pontos/);
    assert.equal(await p.evaluate(() => localStorage.getItem("qr.diario.v1")), texto, "o localStorage da versão 1 foi alterado");
    let banco = await lerBanco(p);
    assert.deepEqual(banco.tentativas.map((t) => t.id).sort(), ["r1", "r2", "r3"]);
    assert.equal(banco.pontos.length, 2);
    const meta = Object.fromEntries(banco.meta.map((m) => [m.chave, m.valor]));
    assert.equal(meta["v1-original"], texto);
    assert.equal(meta.config.migradoDeV1, true);

    await escolherProva(p);
    assert.equal(await p.evaluate(() => location.hash), "#classificar");
    assert.equal(await p.locator("form[data-ponto]").count(), 2);
    // "Penal: penas" não começa com o nome de nenhuma disciplina do edital, então vem sem sugestão. O aluno escolhe.
    const form = p.locator("form[data-ponto]", { hasText: "Crase" });
    await form.locator('[data-c="disc"]').selectOption({ label: "Língua Portuguesa" });
    await form.locator('[data-c="ass"]').selectOption({ label: "5. Emprego do sinal indicativo de crase" });
    await form.locator("button[type=submit]").click();
    await p.waitForFunction(() => document.querySelectorAll("form[data-ponto]").length === 1);
    // A lista de hoje continua com as pendências da versão 1: um ponto a tratar e um em acompanhamento.
    await ir(p, "#hoje");
    assert.equal(await p.locator("#s-tratar .cartao").count(), 1);
    assert.match(await p.innerText("#aviso-classificar"), /Um ponto do seu diário antigo/);
    await p.reload();
    await pronto(p);
    banco = await lerBanco(p);
    assert.equal(banco.pontos.find((x) => x.nome === "Crase").assuntoId, "pmdf-cfp-2023/d1/5");
    assert.equal(banco.tentativas.filter((t) => !t.apagadoEm).length, 3);
    assert.equal(await p.evaluate(() => localStorage.getItem("qr.diario.v1")), texto);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("registrar, corrigir e apagar valem depois de recarregar", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await comDiarioV1(p);
    await escolherProva(p);
    await registrarQuestao(p, { ponto: "Administrativo: atos" });
    await p.reload();
    await esperarVivas(p, 4);
    await ir(p, "#pontos");
    assert.match(await p.innerText("#lista"), /Administrativo: atos/);

    await ir(p, "#editar/r3");
    await p.fill("#f-mudanca", "Agora com anotação");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash.startsWith("#ponto/"));
    await p.locator('button[data-apagar="r3"]').waitFor();
    const idPenal = await p.evaluate(() => window.cadernoApp.caderno.diario.pontos.find((x) => x.nome === "Penal: penas").id);
    await ir(p, "#ponto/" + encodeURIComponent(idPenal));
    await p.locator('button[data-apagar="r1"]').click();
    await p.locator('button[data-apagar="r1"]').click();
    await esperarVivas(p, 3);
    for (let i = 0; i < 50; i++) { // a gravação é assíncrona: espera a marca de exclusão chegar ao banco
      const t = (await lerBanco(p)).tentativas.find((x) => x.id === "r1");
      if (t && t.apagadoEm) break;
      await p.waitForTimeout(100);
    }
    await p.reload();
    await esperarVivas(p, 3);
    const banco = await lerBanco(p);
    assert.equal(banco.tentativas.find((t) => t.id === "r3").mudanca, "Agora com anotação");
    const apagada = banco.tentativas.find((t) => t.id === "r1");
    assert.equal(typeof apagada.apagadoEm, "number");
    assert.equal(apagada.mudanca, undefined, "o texto do registro apagado deveria ter sumido");
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("a cópia leva o diário inteiro para outro aparelho com uma ação em cada um, sem duplicar ao trazer de novo", async () => {
    const a = await navegador.newContext();
    const pa = await novaPagina(a, base);
    await comDiarioV1(pa);
    await escolherProva(pa);
    await ir(pa, "#registrar");
    await pa.selectOption("#f-disc", { index: 1 });
    await pa.fill("#f-total", "10");
    await pa.fill("#f-ac", "10");
    await pa.click("#salvar");
    await pa.waitForFunction(() => /foi registrada/.test(document.querySelector("#vivo").textContent));
    assert.equal(await pa.evaluate(() => window.cadernoApp.caderno.lembreteDeCopia().motivo), "nunca");
    const copia = await textoDaCopia(pa);
    const o = JSON.parse(copia);
    assert.equal(o.formato, "questao-resolvida");
    assert.equal(o.esquema, 2);
    assert.equal(o.dados.tentativas.length, 3);
    assert.equal(o.dados.sessoes.length, 1);
    // Baixar o arquivo marca a cópia como feita, e o lembrete some.
    const [baixado] = await Promise.all([pa.waitForEvent("download"), pa.click("#baixar")]);
    assert.match(baixado.suggestedFilename(), /^estudo-cirurgico-\d{4}-\d{2}-\d{2}\.json$/);
    await pa.waitForFunction(() => /baixado/.test(document.querySelector("#msg-exp").textContent));
    assert.equal(await pa.evaluate(() => window.cadernoApp.caderno.lembreteDeCopia().atrasada), false);

    // No outro aparelho, que acabou de abrir o caderno, basta trazer a cópia: a prova vem junto.
    const b = await navegador.newContext();
    const pb = await novaPagina(b, base);
    assert.match(await trazerCopia(pb, copia, /A cópia entrou/), /itens novos/);
    assert.equal(await vivas(pb), 3);
    await ir(pb, "#hoje");
    assert.match(await pb.innerText("#tela h1"), /Veja o que fazer hoje/);
    assert.equal(await pb.evaluate(() => window.cadernoApp.caderno.diario.sessoes.length), 1);
    await trazerCopia(pb, copia, /já tinha tudo/);
    assert.equal(await vivas(pb), 3);

    // Uma edição no aparelho A chega no B pela cópia seguinte.
    await ir(pa, "#editar/r3");
    await pa.fill("#f-mudanca", "Editado no A");
    await pa.click("#salvar");
    await pa.waitForFunction(() => location.hash.startsWith("#ponto/"));
    const copia2 = await textoDaCopia(pa);
    await trazerCopia(pb, copia2, /A cópia entrou/);
    assert.equal(await pb.evaluate(() => window.cadernoApp.caderno.diario.tentativas.find((t) => t.id === "r3").mudanca), "Editado no A");
    // A última importação pode ser desfeita.
    await pb.click("#desfazer");
    await pb.waitForFunction(() => /desfeita/.test(document.querySelector("#msg-imp").textContent));
    assert.equal(await pb.evaluate(() => window.cadernoApp.caderno.diario.tentativas.find((t) => t.id === "r3").mudanca), "");
    assert.deepEqual([...pa.erros, ...pb.erros], []);
    await a.close();
    await b.close();
  });

  await caso("a cópia cortada ou estranha não altera nada", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await comDiarioV1(p);
    const copia = await textoDaCopia(p);
    await trazerCopia(p, copia.slice(0, copia.length / 2), /não é uma cópia do diário/);
    await trazerCopia(p, "{}", /Não encontrei nenhum registro/);
    assert.equal(await vivas(p), 3);
    await ctx.close();
  });

  await caso("a cópia da versão 1 continua entrando pelo mesmo caminho", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await trazerCopia(p, JSON.stringify({ v: 1, exportadoEm: iso(hoje), registros: REGISTROS_V1 }), /A cópia entrou/);
    assert.equal(await vivas(p), 3);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o service worker guarda o caderno, e ele abre e registra sem internet", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await p.reload(); // a segunda visita já passa pelo service worker
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await pronto(p);
    const guardados = await p.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map((r) => new URL(r.url).pathname));
    for (const f of ["/caderno/index.html", "/js/nucleo/index.js", "/js/armazenamento/caderno.js", "/js/telas/app.js", "/js/telas/semana.js", "/editais/pmdf-cfp-2023.json"]) assert.ok(guardados.includes(f), "não guardou " + f);
    await ctx.setOffline(true);
    await p.reload();
    await pronto(p);
    // Sem rede, o aluno escolhe o edital, registra e abre as telas que ainda não tinha aberto.
    await escolherProva(p);
    await registrarQuestao(p, { ponto: "Offline: ponto" });
    await ir(p, "#semana");
    await p.waitForSelector("#tres-numeros");
    await p.reload();
    await esperarVivas(p, 1);
    await ir(p, "#pontos");
    assert.match(await p.innerText("#lista"), /Offline: ponto/);
    assert.deepEqual(p.erros.filter((e) => !/net::|Failed to fetch/.test(e)), []);
    await ctx.close();
  });

  await caso("sem IndexedDB o caderno guarda as questões no localStorage, como na versão 1, e avisa o que não fica guardado", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base, { semIndexedDB: true });
    await escolherProva(p);
    assert.match(await p.innerText("#aviso-armazenamento"), /guarda só uma parte do diário/);
    await registrarQuestao(p, { ponto: "Fallback: ponto" });
    const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem("qr.diario.v1")));
    assert.equal(guardado.registros.some((r) => r.ponto === "Fallback: ponto"), true);
    await p.reload();
    await esperarVivas(p, 1);
    assert.equal(await p.evaluate(() => window.cadernoApp.caderno.diario.pontos.some((x) => x.nome === "Fallback: ponto")), true);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("sem IndexedDB nem localStorage o caderno avisa que só vale com a página aberta", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base, { semIndexedDB: true, semLocalStorage: true });
    await escolherProva(p);
    assert.match(await p.innerText("#aviso-armazenamento"), /não deixou guardar o diário/);
    await ir(p, "#questao");
    await preencherQuestao(p, { ponto: "Só memória" });
    await p.click("#salvar");
    await p.waitForFunction(() => /vale só enquanto esta página estiver aberta/.test(document.querySelector("#vivo").textContent));
    await ctx.close();
  });

  await caso("o concurso criado a partir do edital modelo, o concurso ativo e a classificação de pontos sobrevivem a recarregar", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await comDiarioV1(p);
    const antes = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const nucleo = await import("/js/nucleo/index.js");
      const caderno = await abrirCaderno();
      const modelo = await (await fetch("/editais/pmdf-cfp-2023.json")).json();
      const ok1 = await caderno.aplicar(nucleo.criarConcursoDoModelo(caderno.diario, modelo, { agora: Date.now(), dataProva: "2099-05-23" }));
      await caderno.definirConcursoAtivo("pmdf-cfp-2023");
      const ponto = caderno.diario.pontos.find((x) => x.nome === "Crase");
      const assunto = caderno.diario.assuntos.find((x) => x.nome === "Emprego do sinal indicativo de crase");
      const ok2 = await caderno.aplicar(nucleo.moverPonto(caderno.diario, { pontoId: ponto.id, assuntoId: assunto.id, agora: Date.now() }));
      return { ok1, ok2, disciplinas: caderno.diario.disciplinas.length };
    });
    assert.deepEqual([antes.ok1, antes.ok2], [true, true]);
    await p.reload();
    await esperarVivas(p, 3);
    const depois = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const caderno = await abrirCaderno();
      const t = caderno.calcular("2099-05-05");
      const crase = t.pontos.find((x) => x.nome === "Crase");
      return {
        concursos: caderno.diario.concursos.filter((c) => !c.provisorio).map((c) => c.id), ativo: caderno.concursoAtivo,
        disciplinas: caderno.diario.disciplinas.filter((d) => !d.provisorio).length, assuntos: caderno.diario.assuntos.filter((a) => !a.provisorio).length,
        peso: crase.pesoRelativo, retaFinal: t.hoje.retaFinal.ativa, aClassificar: t.aClassificar.map((x) => x.nome).sort(), lembrete: caderno.lembreteDeCopia().motivo,
        registrosDaPagina: caderno.estadoV1 ? caderno.estadoV1.registros.length : -1,
      };
    });
    assert.deepEqual(depois.concursos, ["pmdf-cfp-2023"]);
    assert.equal(depois.ativo, "pmdf-cfp-2023");
    assert.deepEqual([depois.disciplinas, depois.assuntos], [12, 236]);
    assert.ok(Math.abs(depois.peso - 10 / 80) < 1e-12);
    assert.equal(depois.retaFinal, true);
    assert.deepEqual(depois.aClassificar, ["Penal: penas"]);
    assert.equal(depois.lembrete, "nunca");
    assert.equal(depois.registrosDaPagina, 3); // a ponte da versão 1 continua vendo os três registros
    assert.equal(await vivas(p), 3);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("registrar, atualizar e apagar por entidade regravam só o que mudou, recusam o inválido e sobrevivem a recarregar", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await comDiarioV1(p);
    const r = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const n = await import("/js/nucleo/index.js");
      const c = await abrirCaderno();
      const escritas = [];
      const put = IDBObjectStore.prototype.put, del = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.put = function (v) { escritas.push("put " + this.name + ":" + (v.id || v.chave)); return put.apply(this, arguments); };
      IDBObjectStore.prototype.delete = function (k) { escritas.push("delete " + this.name + ":" + k); return del.apply(this, arguments); };
      const ponto = c.diario.pontos.find((x) => x.nome === "Crase");
      const t = n.novaTentativa({ data: "2026-03-01", pontoId: ponto.id, marquei: "A", gabarito: "B", certeza: "duvida", causa: "Pegadinha", mudanca: "x" }, { id: "nova1", agora: Date.now() });
      const etapas = {};
      const marca = () => { const x = escritas.splice(0); return x; };
      etapas.registrar = [await c.registrar("tentativas", t), marca()];
      etapas.atualizar = [await c.atualizar("tentativas", "nova1", { mudanca: "y", id: "outro" }), marca()];
      etapas.apagar = [await c.apagar("tentativas", "nova1"), marca()];
      const erros = [];
      for (const f of [() => c.registrar("tentativas", { id: "ruim" }), () => c.registrar("tentativas", t), () => c.atualizar("tentativas", "nova1", { mudanca: "z" }), () => c.atualizar("tentativas", "r1", { certeza: "talvez" }), () => c.apagar("pontos", "nao-existe")]) {
        try { await f(); erros.push("não recusou"); } catch (e) { erros.push(e.message.slice(0, 40)); }
      }
      IDBObjectStore.prototype.put = put; IDBObjectStore.prototype.delete = del;
      return { etapas, erros, versao: c.versao };
    });
    assert.deepEqual(r.etapas.registrar, [true, ["put tentativas:nova1"]]);
    assert.deepEqual(r.etapas.atualizar, [true, ["put tentativas:nova1"]]);
    assert.deepEqual(r.etapas.apagar, [true, ["put tentativas:nova1"]]);
    assert.equal(r.erros.length, 5);
    assert.ok(r.erros.every((e) => e !== "não recusou"), JSON.stringify(r.erros));
    assert.ok(r.versao >= 3);
    await p.reload();
    const banco = await lerBanco(p);
    const t = banco.tentativas.find((x) => x.id === "nova1");
    assert.deepEqual(Object.keys(t).sort(), ["apagadoEm", "atualizadoEm", "criadoEm", "id"], "o registro apagado guarda só o id e as datas");
    assert.equal(banco.tentativas.filter((x) => !x.apagadoEm).length, 3);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("duas abas: o que uma registra aparece na outra sem recarregar", async () => {
    const ctx = await navegador.newContext();
    const a = await novaPagina(ctx, base);
    await comDiarioV1(a);
    await escolherProva(a);
    const b = await novaPagina(ctx, base);
    await esperarVivas(b, 3);
    await ir(b, "#pontos");
    await registrarQuestao(a, { ponto: "Ponto da aba A" });
    await esperarVivas(b, 4, { timeout: 8000 });
    await b.waitForFunction(() => /Ponto da aba A/.test(document.querySelector("#lista").textContent), null, { timeout: 8000 });
    // E de volta: o que a B registra chega na A.
    await registrarQuestao(b, { ponto: "Ponto da aba B" });
    await esperarVivas(a, 5, { timeout: 8000 });
    // Apagar numa aba apaga na outra.
    const idPenal = await a.evaluate(() => window.cadernoApp.caderno.diario.pontos.find((x) => x.nome === "Penal: penas").id);
    await ir(a, "#ponto/" + encodeURIComponent(idPenal));
    await a.locator('button[data-apagar="r1"]').click();
    await a.locator('button[data-apagar="r1"]').click();
    await esperarVivas(b, 4, { timeout: 8000 });
    const banco = await lerBanco(a);
    assert.equal(banco.tentativas.filter((x) => !x.apagadoEm).length, 4);
    assert.deepEqual([...a.erros, ...b.erros], []);
    await ctx.close();
  });

  await caso("o cálculo em segundo plano devolve o mesmo que o da thread principal, e sem trabalhador cai para ela", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await comDiarioV1(p);
    const r = await p.evaluate(async () => {
      let criados = 0;
      const W = window.Worker;
      window.Worker = class extends W { constructor(...a) { criados++; super(...a); } };
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const c = await abrirCaderno();
      await c.criarConcursoDoModelo("pmdf-cfp-2023", { dataProva: "2099-05-23" });
      const hoje = "2099-05-10";
      const principal = JSON.stringify(c.calcular(hoje));
      const segundoPlano = await c.calcularEmSegundoPlano(hoje);
      const parcial = await c.calcularEmSegundoPlano(hoje, { partes: ["hoje"] });
      const semTrabalhador = await (await abrirCaderno({ Worker: null })).calcularEmSegundoPlano(hoje);
      const ordem = ["hoje", "indicadores", "causaDominante", "leituraDaSemana", "pontos", "aClassificar"];
      // Compara sem depender da ordem das chaves dos objetos. A ordem das listas tem de ser a mesma.
      const canon = (o) => (Array.isArray(o) ? o.map(canon) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, canon(o[k])])) : o);
      const texto = (o) => JSON.stringify(canon(Object.fromEntries(ordem.map((k) => [k, JSON.parse(JSON.stringify(o[k]))]))));
      return {
        igual: texto(segundoPlano) === texto(JSON.parse(principal)),
        igualSemTrabalhador: texto(semTrabalhador) === texto(segundoPlano),
        partesPedidas: Object.keys(parcial), criados, retaFinalAtiva: segundoPlano.hoje.retaFinal.ativa, pontos: segundoPlano.pontos.length,
      };
    });
    assert.equal(r.igual, true, "o cálculo em segundo plano difere do da thread principal");
    assert.equal(r.igualSemTrabalhador, true);
    assert.deepEqual(r.partesPedidas, ["hoje"]);
    assert.ok(r.criados >= 1, "o trabalhador deveria ter sido criado");
    assert.equal(r.retaFinalAtiva, true);
    assert.equal(r.pontos, 2);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("espaço usado, lista de editais modelo e criação do concurso por nome", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    const r = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const c = await abrirCaderno();
      const espaco = await c.espaco();
      const modelos = await c.modelosDisponiveis();
      const id = await c.criarConcursoDoModelo("pmdf-cfp-2023");
      let erro = "";
      try { await c.criarConcursoDoModelo("nao-existe"); } catch (e) { erro = e.message; }
      let repetido = "";
      try { await c.criarConcursoDoModelo("pmdf-cfp-2023"); } catch (e) { repetido = e.message; }
      return { espaco, modelos, id, ativo: c.concursoAtivo, erro, repetido, assuntos: c.diario.assuntos.length };
    });
    assert.ok(typeof r.espaco.usado === "number" && r.espaco.quota > 0 && r.espaco.fracao >= 0);
    assert.deepEqual(r.modelos.map((m) => m.id), ["pmdf-cfp-2023"]);
    assert.deepEqual([r.id, r.ativo, r.assuntos], ["pmdf-cfp-2023", "pmdf-cfp-2023", 236]);
    assert.match(r.erro, /Não existe o edital modelo/);
    assert.match(r.repetido, /Já existe um concurso/);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o caderno pede ao navegador que não apague os dados, uma vez, e só se ainda não estiverem protegidos", async () => {
    for (const jaProtegido of [false, true]) {
      const ctx = await navegador.newContext();
      const p = await ctx.newPage();
      await p.route(/fonts\./, (r) => r.abort());
      await p.addInitScript((protegido) => {
        window.__pedidos = 0;
        navigator.storage.persisted = async () => protegido;
        navigator.storage.persist = async () => { window.__pedidos++; return true; };
      }, jaProtegido);
      await p.goto(base + "/caderno/");
      await p.waitForFunction(() => window.cadernoApp && window.cadernoApp.caderno);
      await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => window.__pedidos), jaProtegido ? 0 : 1);
      await ctx.close();
    }
  });

  await navegador.close();
  servidor.close();
  process.exit(fechar() ? 1 : 0);
})();
