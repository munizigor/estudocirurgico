// Teste no navegador (Chromium, com tela de celular): os fluxos do método nas telas novas.
// Sessão em lote e detalhamento, causa obrigatória, teto da revisão, novo exame, volta à teoria, alta,
// leitura da semana, medição, simulado e tamanho dos alvos de toque. Roda com: npm run teste:navegador

const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright");
const { servir, diaIso, pronto, novaPagina, ir, escolherProva, marcar, preencherQuestao, preencherBloco, lerBanco, corredor } = require("./apoio.cjs");

const { caso, fechar } = corredor();
const CELULAR = devices["Pixel 7"];

// Põe pontos e tentativas no diário pela fachada, como se o aluno já usasse o caderno há alguns dias.
// l é a leitura (ac, ad, ed ou ec) e dias é a distância de hoje.
async function semear(p, pontos) {
  const dados = pontos.map((pt) => ({ ...pt, tentativas: pt.tentativas.map((t) => ({ ...t, data: diaIso(t.dias) })) }));
  await p.evaluate(async (lista) => {
    const app = window.cadernoApp, n = app.nucleo, c = app.caderno;
    const disciplinas = app.cat.disciplinas;
    const R = { ac: ["A", "A", "certeza"], ad: ["A", "A", "duvida"], ed: ["A", "B", "duvida"], ec: ["A", "B", "certeza"] };
    let k = 0;
    for (const pt of lista) {
      const assunto = app.cat.assuntosDe(disciplinas[pt.disciplina || 0].id)[0].id;
      const ponto = n.novoPonto({ assuntoId: assunto, nome: pt.nome }, { id: "p-" + pt.nome, agora: Date.now() });
      await c.registrar("pontos", ponto);
      for (const t of pt.tentativas) {
        const [m, g, ce] = R[t.l];
        k++;
        await c.registrar("tentativas", n.novaTentativa({
          data: t.data, pontoId: ponto.id, marquei: m, gabarito: g, certeza: ce, causa: t.l === "ac" ? "" : (t.causa || "Esqueci"),
          mudanca: t.mudanca ?? (t.l === "ac" ? "" : "anotado"), referencia: t.ref || "", origem: t.origem || "estudo",
        }, { id: "t-" + k + "-" + pt.nome, agora: Date.now() + k }));
      }
    }
    await app.removerExemplo();
  }, dados);
  await ir(p, "#hoje");
}

async function abrirComProva(navegador, base, opcoes) {
  const ctx = await navegador.newContext({ ...CELULAR });
  const p = await novaPagina(ctx, base);
  await escolherProva(p, opcoes);
  return { ctx, p };
}

async function registrarSessao(p, { total, acertos, data, disciplina = 1 }) {
  if (!(await p.inputValue("#f-disc"))) await p.selectOption("#f-disc", { index: disciplina });
  await p.fill("#f-total", String(total));
  await p.fill("#f-ac", String(acertos));
  if (data) await p.evaluate((d) => { document.querySelector("#f-data").value = d; }, data);
  await p.click("#salvar");
  await p.waitForFunction(() => /registrada/.test(document.querySelector("#vivo").textContent));
  await p.evaluate(() => { document.querySelector("#vivo").textContent = ""; });
}

(async () => {
  const servidor = await servir();
  const base = "http://127.0.0.1:" + servidor.address().port;
  const navegador = await chromium.launch();

  await caso("uma sessão de 30 questões pede dois números, e o detalhe cobra a causa de cada questão que sobrou", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await ir(p, "#sessao");
    const inicio = Date.now();
    await p.selectOption("#f-disc", { label: "Língua Portuguesa" });
    await p.fill("#f-total", "30");
    await p.fill("#f-ac", "27");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash.startsWith("#detalhar/"));
    await p.waitForSelector("#faltam");
    assert.ok(Date.now() - inicio < 15000, "a sessão em lote deveria ser registrada em poucos segundos");
    assert.match(await p.innerText("#faltam"), /Faltam 3 questões de 3/);

    // Sem causa, o caderno não guarda e diz por quê.
    await preencherQuestao(p, { ponto: "Crase antes de pronome", assunto: 5, mudanca: "" });
    await p.locator('input[name="causa"]:checked').evaluate((e) => { e.checked = false; });
    await p.click("#salvar");
    assert.match(await p.innerText("#erros"), /Escolha a causa/);
    assert.equal(await p.evaluate(() => window.cadernoApp.caderno.diario.tentativas.filter((t) => !t.exemplo).length), 0);
    // Com a causa, aparece o tratamento da família e a questão é guardada, mesmo sem a anotação.
    await marcar(p, "causa", "Confundi");
    assert.match(await p.innerText("#prescricao"), /A memória falhou.*lado a lado/);
    await p.click("#salvar");
    await p.waitForFunction(() => /Faltam 2 questões de 3/.test((document.querySelector("#faltam") || {}).textContent || ""));
    // O acerto com certeza já está contado na sessão, então não entra no detalhe.
    await preencherQuestao(p, { ponto: "Outro ponto", marquei: "A", gabarito: "A" });
    await p.click("#salvar");
    assert.match(await p.innerText("#erros"), /já está contado na sessão/);
    await preencherQuestao(p, { ponto: "Regência verbal", marquei: "A", gabarito: "A", certeza: "Dúvida", causa: "Pegadinha" });
    await p.click("#salvar");
    await p.waitForFunction(() => /Falta 1 questão de 3/.test((document.querySelector("#faltam") || {}).textContent || ""));
    // Quem para no meio encontra a sessão na lista de tratar, junto do ponto sem anotação.
    await ir(p, "#hoje");
    assert.match(await p.innerText("#s-tratar"), /Faltam 1|Falta 1/);
    assert.match(await p.innerText("#s-tratar"), /Crase antes de pronome/);
    await p.click("#s-tratar [data-sessao] a.botao");
    await p.waitForSelector("#f-ponto");
    await preencherQuestao(p, { ponto: "Crase antes de pronome", certeza: "Dúvida", causa: "Desatenção" });
    assert.equal(await p.locator("#c-assunto").isVisible(), false, "o ponto já existe, então o assunto não é pedido");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    const r = await p.evaluate(() => {
      const c = window.cadernoApp.calc;
      return { feitas: c.indicadores.questoesFeitas.total, sessoes: c.hoje.tratar.sessoes.length, voltar: c.hoje.voltarTeoria.map((x) => x.nome), incompleto: c.indicadores.acertoCerteza.geral.incompleto };
    });
    assert.deepEqual(r, { feitas: 30, sessoes: 0, voltar: ["Crase antes de pronome"], incompleto: false });
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("a lista de revisão do dia nunca passa do teto que o aluno escolheu, e as revisões feitas contam", async () => {
    const { ctx, p } = await abrirComProva(navegador, base, { teto: 5 });
    // 22 pontos vencidos: 2 com erro com certeza na última tentativa e 20 com acerto na dúvida.
    await semear(p, Array.from({ length: 22 }, (_, i) => ({ nome: "Ponto " + String(i + 1).padStart(2, "0"), tentativas: [{ dias: -3 - (i % 4), l: i < 2 ? "ec" : "ad" }] })));
    assert.equal(await p.locator("#s-revisar .cartao").count(), 5);
    assert.match(await p.innerText("#s-revisar h2"), /Revisar \(5\)/);
    assert.deepEqual(await p.evaluate(() => { const r = window.cadernoApp.calc.hoje.revisar; return [r.foraDoTeto, r.feitasHoje]; }), [17, 0]);
    // Os de erro com certeza vêm na frente, com o motivo escrito.
    const primeiros = await p.locator("#s-revisar .cartao").evaluateAll((l) => l.slice(0, 2).map((x) => x.innerText));
    for (const texto of primeiros) assert.match(texto, /Erro com certeza/);
    // A revisão sai da lista com o ponto já definido: o aluno informa só a resposta, a certeza e o gabarito.
    await p.locator("#s-revisar .cartao a.botao").first().click();
    await p.waitForSelector("#g-marquei");
    assert.equal(await p.locator("#f-ponto").count(), 0);
    await preencherQuestao(p, { marquei: "B", gabarito: "B" });
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    assert.match(await p.innerText("#vivo"), /Próxima revisão em/);
    assert.equal(await p.locator("#s-revisar .cartao").count(), 4);
    assert.equal(await p.evaluate(() => window.cadernoApp.calc.hoje.revisar.feitasHoje), 1);
    const banco = await lerBanco(p);
    assert.equal(banco.tentativas.filter((t) => t.origem === "revisao").length, 1);
    // Mudar o teto muda a lista na hora.
    await ir(p, "#mais/concurso");
    await p.fill("#f-teto", "3");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    assert.equal(await p.locator("#s-revisar .cartao").count(), 2);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("perto da prova, a tela de hoje começa pelas revisões, traz a revisão antes da prova e a revisão geral (caso do capítulo 8)", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    // Hoje é o dia 43 do caso do livro, e a prova é no dia 60.
    const d = (n) => n - 43;
    await semear(p, [
      { nome: "Art. 5º, caput", tentativas: [{ dias: d(1), l: "ec", causa: "Confundi" }, { dias: d(2), l: "ac" }, { dias: d(9), l: "ac" }, { dias: d(39), l: "ac" }] },
      { nome: "Associações", tentativas: [{ dias: d(1), l: "ad" }, { dias: d(2), l: "ac" }, { dias: d(9), l: "ac" }, { dias: d(39), l: "ac" }] },
      { nome: "Direito de reunião", tentativas: [{ dias: d(1), l: "ed", causa: "Pegadinha" }, { dias: d(2), l: "ad" }, { dias: d(3), l: "ac" }, { dias: d(10), l: "ac" }, { dias: d(40), l: "ac" }] },
      { nome: "Ponto sem tratar", tentativas: [{ dias: 0, l: "ed", mudanca: "" }] },
    ]);
    await p.evaluate(async (prova) => {
      const app = window.cadernoApp;
      await app.caderno.atualizar("concursos", app.caderno.concursoAtivo, { dataProva: prova });
    }, diaIso(17));
    await ir(p, "#hoje");
    await p.waitForSelector("#s-reta");
    // A ordem da rotina: revisar primeiro, depois a revisão geral e o que falta tratar.
    const ordem = await p.locator("#tela section.bloco").evaluateAll((l) => l.map((x) => x.id));
    assert.deepEqual(ordem.slice(0, 3), ["s-revisar", "s-reta", "s-tratar"]);
    const cartoes = await p.locator("#s-revisar .cartao").allInnerTexts();
    assert.equal(cartoes.length, 2);
    for (const texto of cartoes) assert.match(texto, /Antes da prova/);
    // Entram o caput (erro com certeza) e o ponto que ainda não recebeu alta. Os outros dois têm alta e ficam fora.
    assert.match(await p.innerText("#s-reta h2"), /Revisão geral antes da prova \(2\)/);
    await p.click('#s-reta a.botao');
    await p.waitForFunction(() => location.hash === "#retafinal" && /Revisão geral/.test(document.querySelector("#tela h1").textContent));
    const geral = await p.locator("#tela .cartao").allInnerTexts();
    assert.equal(geral.length, 2);
    assert.ok(geral.some((t) => /Art\. 5º, caput/.test(t)) && geral.some((t) => /Ponto sem tratar/.test(t)));
    assert.ok(!geral.some((t) => /Associações|Direito de reunião/.test(t)));
    await ctx.close();
  });

  await caso("o novo exame avisa sobre questão repetida e mesmo dia sem bloquear, aceita a tentativa de memória e dá alta", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await semear(p, [
      { nome: "Quase resolvido", tentativas: [{ dias: -12, l: "ec", ref: "Cebraspe 2021 Q10" }, { dias: -8, l: "ac", ref: "FGV 2022 Q3" }] },
      { nome: "Sem outra questão", tentativas: [{ dias: -1, l: "ed" }] },
    ]);
    await p.locator('#s-revisar [data-ponto="p-Quase resolvido"] a.botao').click();
    await p.waitForSelector("#f-ref");
    await p.fill("#f-ref", "cebraspe 2021  q10");
    await p.waitForSelector('[data-aviso="questao-repetida"]');
    await p.fill("#f-ref", "Outra questão, AOCP 2023");
    await p.waitForFunction(() => !document.querySelector('[data-aviso="questao-repetida"]'));
    await preencherQuestao(p, { marquei: "C", gabarito: "C" });
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    assert.match(await p.innerText("#vivo"), /Recebeu alta\. Volta em/);

    // Tentativa de memória, para quando não existe outra questão do ponto.
    await p.locator('#s-revisar [data-ponto="p-Sem outra questão"] a.botao').click();
    await p.waitForSelector("#f-memoria");
    await p.check("#f-memoria");
    assert.equal(await p.locator("#g-marquei").isVisible(), false);
    await marcar(p, "acertou", "Acertei");
    await marcar(p, "certeza", "Certeza");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    const memoria = (await lerBanco(p)).tentativas.find((t) => t.modo === "memoria");
    assert.deepEqual([memoria.acertou, memoria.certeza, memoria.origem], [true, "certeza", "revisao"]);

    // Uma segunda tentativa no mesmo dia recebe o aviso, e mesmo assim é guardada.
    await ir(p, "#revisar/" + encodeURIComponent("p-Sem outra questão"));
    await p.waitForSelector('[data-aviso="mesmo-dia"]');
    await preencherQuestao(p, { marquei: "A", gabarito: "A" });
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    assert.equal((await lerBanco(p)).tentativas.filter((t) => t.pontoId === "p-Sem outra questão").length, 3);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("dois erros seguidos tiram o ponto da revisão com questão até o aluno registrar que reviu a teoria", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await semear(p, [{ nome: "Erro que voltou", tentativas: [{ dias: -3, l: "ed" }, { dias: -2, l: "ec" }] }]);
    assert.equal(await p.locator("#s-teoria .cartao").count(), 1);
    assert.equal(await p.locator("#s-revisar .cartao").count(), 0);
    await p.click('#s-teoria button[data-acao="teoria"]');
    await p.waitForFunction(() => !document.querySelector("#s-teoria"));
    const estado = await p.evaluate(() => window.cadernoApp.calc.pontos.find((x) => x.nome === "Erro que voltou"));
    assert.equal(estado.voltarTeoria, false);
    assert.equal(estado.proxima, diaIso(1));
    assert.equal((await lerBanco(p)).pontos.find((x) => x.nome === "Erro que voltou").teoriaRevisoes, 1);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o ponto em falta tratar sai da lista quando o aluno escreve a mudança no material", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await semear(p, [{ nome: "Sem anotação", tentativas: [{ dias: -1, l: "ec", mudanca: "", causa: "Pegadinha" }] }]);
    await p.click("#s-tratar a.botao");
    await p.waitForSelector("#f-mudanca");
    assert.match(await p.innerText("#prescricao"), /Pegadinha.*A leitura falhou/);
    await p.click("#salvar");
    assert.match(await p.innerText("#erros"), /Escreva a mudança/);
    await p.fill("#f-mudanca", "Grifei a palavra exceto no enunciado.");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    assert.equal(await p.locator("#s-tratar").count(), 0);
    assert.equal(await p.evaluate(() => window.cadernoApp.calc.pontos[0].situacao), "acomp");
    await ctx.close();
  });

  await caso("a leitura da semana mostra os três números com a semana anterior ao lado e termina numa decisão", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    // Semana da leitura: a última fechada, ou a corrente se hoje é domingo. A anterior fica sete dias antes.
    const s = await p.evaluate(() => window.cadernoApp.calc.indicadores.semana);
    const dias = (isoData) => Math.round((new Date(isoData + "T12:00:00") - new Date(diaIso0 + "T12:00:00")) / 86400000);
    const diaIso0 = diaIso(0);
    await ir(p, "#sessao");
    await registrarSessao(p, { total: 20, acertos: 20, data: s.inicio });
    await ir(p, "#sessao");
    await registrarSessao(p, { total: 10, acertos: 10, data: s.anteriorInicio });
    await semear(p, [
      { nome: "Voltou na semana", tentativas: [{ dias: dias(s.anteriorInicio), l: "ed" }, { dias: dias(s.inicio), l: "ec" }] },
      { nome: "Alta na semana", tentativas: [{ dias: dias(s.anteriorInicio) - 3, l: "ec" }, { dias: dias(s.anteriorInicio), l: "ac" }, { dias: dias(s.inicio), l: "ac" }] },
    ]);
    await ir(p, "#semana");
    await p.waitForSelector("#tres-numeros");
    const cartoes = await p.locator("#tres-numeros .num").evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, " ")));
    assert.equal(cartoes.length, 3);
    for (const c of cartoes) assert.match(c, /semana anterior/);
    // 20 da sessão mais 2 tentativas avulsas, com 21 acertos com certeza. Na anterior, 10 mais 2, com 11.
    assert.match(cartoes[0], /Acerto tendo certeza 95% 21 de 22 questões 92% semana anterior/);
    assert.match(cartoes[1], /Erros que voltam 1 nesta semana 0 semana anterior/);
    assert.match(cartoes[2], /Pontos com alta 1 nesta semana 0 semana anterior/);
    assert.match(await p.innerText("#recomendacoes"), /Coloque mais tempo em/);
    // O cartão de foco guarda a decisão da semana num toque.
    await p.click("#recomendacoes button[data-foco-assunto]");
    await p.waitForFunction(() => document.querySelector("#recomendacoes button[data-foco-assunto]").disabled);
    // O caderno não usa meta de acerto, não projeta nota e não compara alunos.
    assert.doesNotMatch(await p.innerText("#tela"), /nota projetada|ranking|outros candidatos|meta de acerto de/i);
    await ir(p, "#hoje");
    assert.match(await p.innerText("#decisao"), /Foco da semana/);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("quem refaz o ponto de partida vê os dois resultados lado a lado", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await ir(p, "#sessao?tipo=medicao");
    await registrarSessao(p, { total: 30, acertos: 12, data: diaIso(-20) });
    // As questões que sobraram vão para o detalhamento, como em qualquer sessão. A medição já vale com os números da sessão.
    await p.waitForFunction(() => location.hash.startsWith("#detalhar/"));
    await ir(p, "#sessao?tipo=medicao");
    await p.waitForFunction(() => document.querySelectorAll("#medicoes .num").length === 1);
    await registrarSessao(p, { total: 30, acertos: 21 });
    await p.waitForFunction(() => location.hash.startsWith("#detalhar/"));
    await ir(p, "#sessao?tipo=medicao");
    await p.waitForFunction(() => document.querySelectorAll("#medicoes .num").length === 2);
    const lado = await p.locator("#medicoes .num").evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, " ")));
    assert.equal(lado.length, 2);
    assert.match(lado[0], /40%.*12 de 30/);
    assert.match(lado[1], /70%.*21 de 30/);
    const caixas = await p.locator("#medicoes .num").evaluateAll((l) => l.map((x) => x.getBoundingClientRect().top));
    assert.equal(caixas[0], caixas[1], "os dois resultados deveriam ficar na mesma linha");
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o simulado entra por disciplina, e os erros dele seguem o mesmo caminho dos demais", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await ir(p, "#simulado");
    await p.fill("#f-nome", "Simulado 1");
    await p.fill("#s-total-0", "10");
    await p.fill("#s-total-1", "10");
    await p.fill("#s-acertos-0", "6");
    await p.fill("#s-brancos-0", "1");
    // Os erros saem da conta, e a tela mostra o resultado na hora.
    assert.match(await p.locator('.sim-disc[data-disc] [data-c="resultado"]').first().innerText(), /3 erros/);
    await p.fill("#s-acertos-1", "9");
    await p.fill("#s-brancos-1", "5");
    await p.click("#salvar");
    assert.match(await p.innerText("#erros"), /acertos e brancos passam do total/);
    await p.fill("#s-brancos-1", "1");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash.startsWith("#questao?simulado="));
    await p.waitForSelector("#f-ponto");
    await preencherQuestao(p, { ponto: "Erro do simulado", causa: "Interpretei mal" });
    await p.click("#salvar");
    await p.waitForFunction(() => window.cadernoApp.caderno.diario.tentativas.some((t) => t.origem === "simulado"));
    const banco = await lerBanco(p);
    const sim = banco.simulados[0];
    assert.deepEqual(sim.disciplinas.map((l) => [l.total, l.acertos, l.erros, l.brancos]), [[10, 6, 3, 1], [10, 9, 0, 1]]);
    assert.equal(banco.tentativas.find((t) => t.origem === "simulado").simuladoId, sim.id);
    const lista = await p.evaluate(() => window.cadernoApp.calc.indicadores.simulados.lista.map((x) => [x.acertos, x.erros, x.brancos, x.total]));
    assert.deepEqual(lista, [[15, 3, 2, 20]]);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("a prova fora da lista é criada à mão, com os assuntos entrando conforme o uso", async () => {
    const ctx = await navegador.newContext({ ...CELULAR });
    const p = await novaPagina(ctx, base);
    await p.check('input[name="prova"][value="__manual"]');
    await p.fill("#f-nome", "PCDF, Agente");
    await p.fill("#f-disciplinas", "Direito Penal\nLíngua Portuguesa");
    await p.click("#salvar");
    await p.waitForFunction(() => location.hash === "#hoje");
    await ir(p, "#registrar");
    await p.selectOption("#q-disc-1", { label: "Direito Penal" });
    await preencherBloco(p, 1, { ponto: "Erro de tipo", marquei: "Certo", gabarito: "Errado" });
    await p.click("#salvar");
    await p.waitForFunction(() => window.cadernoApp.caderno.diario.tentativas.length === 1);
    await p.reload();
    await pronto(p);
    const banco = await lerBanco(p);
    assert.equal(banco.assuntos.find((a) => a.nome === "Geral").disciplinaId, banco.disciplinas.find((d) => d.nome === "Direito Penal").id);
    assert.equal(banco.pontos[0].assuntoId, banco.assuntos[0].id);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o registro lança várias questões de uma vez, com + para acrescentar e − para tirar", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await ir(p, "#registrar");
    assert.equal(await p.locator(".questao").count(), 1);
    assert.equal(await p.locator('.questao [data-remover]').isVisible(), false, "a única questão não pode ser tirada");
    await p.selectOption("#q-disc-1", { label: "Língua Portuguesa" });
    await preencherBloco(p, 1, { ponto: "Emprego do sinal indicativo de crase", marquei: "A", gabarito: "A" });
    // A lista do campo de assunto sugere os assuntos do edital da disciplina.
    assert.ok((await p.evaluate(() => [...document.querySelectorAll("#q-lista-1 option")].map((o) => o.value))).includes("Ortografia"));
    assert.equal(await p.locator('.questao[data-i="1"] [data-c="erro"]').isVisible(), false, "acerto com certeza não pede causa");
    await p.click("#mais-questao");
    // A questão nova já vem com a disciplina e o assunto da anterior.
    assert.equal(await p.inputValue("#q-disc-2"), await p.inputValue("#q-disc-1"));
    await preencherBloco(p, 2, { ponto: "Regência do verbo assistir", causa: "Confundi", questao: "AOCP 2023, Q12: O verbo assistir, no sentido de ver, é transitivo direto." });
    await p.click("#mais-questao");
    assert.equal(await p.innerText("#salvar"), "Salvar 3 questões");
    await p.click('.questao[data-i="3"] [data-remover]');
    assert.equal(await p.locator(".questao").count(), 2);
    assert.equal(await p.innerText("#salvar"), "Salvar 2 questões");
    // Sem a causa do erro, nada é guardado e o aviso aparece na própria questão.
    await p.locator('input[name="causa-2"]:checked').evaluate((e) => { e.checked = false; });
    await p.click("#salvar");
    assert.match(await p.innerText('.questao[data-i="2"] [data-c="erros"]'), /Escolha a causa/);
    assert.equal(await p.evaluate(() => window.cadernoApp.caderno.diario.tentativas.filter((t) => !t.exemplo).length), 0);
    await p.locator("#q-causa-2 label.op", { hasText: /^Confundi$/ }).click();
    await p.click("#salvar");
    await p.waitForFunction(() => window.cadernoApp.caderno.diario.tentativas.filter((t) => !t.exemplo && !t.apagadoEm).length === 2);
    assert.match(await p.innerText("#vivo"), /2 questões registradas/);
    const r = await p.evaluate(() => window.cadernoApp.calc.pontos.map((x) => [x.nome, x.situacao]).sort());
    assert.deepEqual(r, [["Emprego do sinal indicativo de crase", "sem"], ["Regência do verbo assistir", "acomp"]]);
    const onde = await p.evaluate(() => { const app = window.cadernoApp; return app.caderno.diario.pontos.filter((x) => !x.exemplo).map((x) => [x.nome, app.cat.nomeDoAssunto(x.assuntoId)]).sort(); });
    assert.deepEqual(onde, [["Emprego do sinal indicativo de crase", "5. Emprego do sinal indicativo de crase"], ["Regência do verbo assistir", "Geral"]]);
    // O texto da questão fica guardado e aparece no histórico do ponto.
    const idRegencia = await p.evaluate(() => window.cadernoApp.caderno.diario.pontos.find((x) => x.nome === "Regência do verbo assistir").id);
    await ir(p, "#ponto/" + encodeURIComponent(idRegencia));
    assert.match(await p.innerText("#historico"), /AOCP 2023, Q12: O verbo assistir/);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o tour abre na primeira visita à tela de hoje, passa por todas as partes e não volta depois de visto", async () => {
    const ctx = await navegador.newContext({ ...CELULAR });
    const p = await novaPagina(ctx, base, { comTour: true });
    // A data da prova já vem do edital modelo, e o aluno pode mudar.
    await p.waitForSelector('input[name="prova"][value="pmdf-cfp-2023"]');
    assert.equal(await p.inputValue("#f-prova"), "2027-06-30");
    await escolherProva(p, { fecharTour: false });
    await p.waitForSelector(".tour-caixa");
    const total = Number((await p.innerText(".tour-passo")).match(/de (\d+)/i)[1]);
    assert.ok(total >= 6, "o tour deveria ter pelo menos seis passos");
    for (let i = 1; i < total; i++) {
      assert.match(await p.innerText(".tour-passo"), new RegExp(`^${i} de ${total}$`, "i"));
      await p.click('.tour [data-tour="proximo"]');
    }
    assert.equal(await p.innerText('.tour [data-tour="proximo"]'), "Começar");
    await p.click('.tour [data-tour="proximo"]');
    assert.equal(await p.locator(".tour").count(), 0);
    await p.reload();
    await pronto(p);
    await p.waitForTimeout(300);
    assert.equal(await p.locator(".tour").count(), 0, "o tour voltou depois de visto");
    // Pelo Mais, o aluno revê o tour, e o Esc fecha.
    await ir(p, "#mais");
    await p.click("#ver-tour");
    await p.waitForSelector(".tour-caixa");
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".tour").count(), 0);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o número no ícone acompanha a lista de hoje, a previsão fica no banco para o service worker, e o lembrete sai uma vez no dia", async () => {
    const ctx = await navegador.newContext({ ...CELULAR });
    // O número no ícone é anotado aqui, em vez de ir para o sistema.
    await ctx.addInitScript(() => {
      window.__selo = [];
      navigator.setAppBadge = (n) => { window.__selo.push(n); return Promise.resolve(); };
      navigator.clearAppBadge = () => { window.__selo.push(0); return Promise.resolve(); };
    });
    const p = await novaPagina(ctx, base);
    await escolherProva(p, { teto: 5 });
    await semear(p, Array.from({ length: 9 }, (_, i) => ({ nome: "Ponto " + (i + 1), tentativas: [{ dias: i < 7 ? -3 : 2 - i, l: "ad" }] })));
    const naTela = Number(await p.innerText("#conta-hoje"));
    assert.ok(naTela > 0, "a tela de hoje deveria ter pendências");
    await p.waitForFunction((n) => window.__selo.at(-1) === n, naTela);
    // A previsão chega ao banco um instante depois e começa no número de hoje.
    const previsaoNoBanco = () => p.evaluate(async () => {
      const b = await new Promise((r) => { const q = indexedDB.open("qr-caderno"); q.onsuccess = () => r(q.result); });
      const v = await new Promise((r) => { const g = b.transaction("meta").objectStore("meta").get("previsao"); g.onsuccess = () => r(g.result && g.result.valor); });
      b.close();
      return JSON.stringify(v) === JSON.stringify(window.cadernoApp.calc.previsao);
    });
    for (let i = 0; i < 40 && !(await previsaoNoBanco()); i++) await p.waitForTimeout(50);
    assert.ok(await previsaoNoBanco(), "a previsão deveria estar no banco");
    const previsao = await p.evaluate(() => window.cadernoApp.calc.previsao);
    assert.equal(previsao.contas[0], naTela);
    assert.equal(previsao.contas.length, 14);
    // O service worker lê a mesma previsão e põe o mesmo número no ícone, mas só depois que o caderno abriu instalado.
    await p.evaluate(() => navigator.serviceWorker.ready);
    const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
    const seloDoServiceWorker = () => sw.evaluate(async () => {
      const anotados = [];
      Object.defineProperty(self.navigator, "setAppBadge", { value: (n) => { anotados.push(n); return Promise.resolve(); }, configurable: true });
      Object.defineProperty(self.navigator, "clearAppBadge", { value: () => { anotados.push(0); return Promise.resolve(); }, configurable: true });
      await atualizarSelo();
      return anotados;
    });
    assert.deepEqual(await seloDoServiceWorker(), []);
    await p.evaluate(() => window.cadernoApp.caderno.guardarMeta("instalado", true));
    const doServiceWorker = await seloDoServiceWorker();
    assert.deepEqual(doServiceWorker, [naTela]);
    // Quando o Chrome acorda o caderno, o lembrete sai uma vez no dia, e só se o aluno ainda não abriu o caderno naquele dia.
    const despertar = (horas) => sw.evaluate(async (h) => {
      const mostrados = [];
      Object.defineProperty(self.navigator, "setAppBadge", { value: () => Promise.resolve(), configurable: true });
      Object.defineProperty(self.navigator, "clearAppBadge", { value: () => Promise.resolve(), configurable: true });
      Object.defineProperty(self, "Notification", { value: { permission: "granted" }, configurable: true });
      self.registration.showNotification = (titulo, opcoes) => { mostrados.push(opcoes.body); return Promise.resolve(); };
      const agora = new Date();
      agora.setHours(h, 0, 0, 0);
      await aoDespertar(agora);
      return mostrados;
    }, horas);
    assert.deepEqual(await despertar(10), [], "o caderno foi aberto hoje, então não há lembrete");
    await p.evaluate(() => window.cadernoApp.caderno.guardarMeta("aberturaEm", "2000-01-01"));
    assert.deepEqual(await despertar(6), [], "de madrugada não há lembrete");
    assert.deepEqual(await despertar(10), [`Você tem ${naTela} itens no caderno hoje.`]);
    assert.deepEqual(await despertar(15), [], "o lembrete sai uma vez só no dia");
    const ultimo = await p.evaluate(() => window.cadernoApp.caderno.lerMeta("ultimoLembrete"));
    assert.equal(ultimo, await p.evaluate(() => window.cadernoApp.hoje));
    // Sem pendências, o número some.
    await p.evaluate(async () => {
      const c = window.cadernoApp.caderno;
      for (const t of c.diario.tentativas.filter((x) => !x.apagadoEm)) await c.apagar("tentativas", t.id);
    });
    await ir(p, "#hoje");
    await p.waitForFunction(() => window.__selo.at(-1) === 0);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("depois do primeiro registro, o caderno instalado convida para o lembrete, e a tela Mais liga e desliga", async () => {
    // O service worker fica de fora: com o caderno "instalado", ele mexeria no ícone, e o Chromium sem tela cai com isso.
    const ctx = await navegador.newContext({ ...CELULAR, serviceWorkers: "block" });
    // O caderno aberto pelo ícone, com o pedido de autorização respondido pelo teste.
    await ctx.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q === "(display-mode: standalone)" ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : original(q));
      const estado = { permission: sessionStorage.getItem("permissao") || "default" };
      window.Notification = {
        get permission() { return estado.permission; },
        requestPermission: async () => { estado.permission = window.__resposta || "granted"; sessionStorage.setItem("permissao", estado.permission); return estado.permission; },
      };
      navigator.setAppBadge = () => Promise.resolve();
      navigator.clearAppBadge = () => Promise.resolve();
    });
    const p = await novaPagina(ctx, base);
    await escolherProva(p);
    assert.equal(await p.locator("#aviso-lembrete").count(), 0, "antes do primeiro registro não há convite");
    await semear(p, [{ nome: "Ponto do convite", tentativas: [{ dias: -3, l: "ad" }] }]);
    assert.equal(await p.locator("#aviso-lembrete").count(), 1);
    // "Agora não" some com o convite, e ele não volta.
    await p.click('#aviso-lembrete [data-acao="dispensar-lembrete"]');
    assert.equal(await p.locator("#aviso-lembrete").count(), 0);
    await ir(p, "#mais");
    await ir(p, "#hoje");
    assert.equal(await p.locator("#aviso-lembrete").count(), 0);
    // Em Mais, o aluno ativa, desliga e liga de novo. A escolha fica no banco, onde o service worker lê.
    await ir(p, "#mais");
    await p.click("#ativar-lembrete");
    await p.waitForSelector("#f-lembrete:not([disabled])");
    assert.equal(await p.isChecked("#f-lembrete"), true);
    assert.equal(await p.evaluate(() => window.cadernoApp.caderno.lerMeta("lembrete")), true);
    await p.click("#f-lembrete");
    await p.waitForFunction(async () => (await window.cadernoApp.caderno.lerMeta("lembrete")) === false);
    await p.click("#f-lembrete");
    await p.waitForFunction(async () => (await window.cadernoApp.caderno.lerMeta("lembrete")) === true);
    assert.deepEqual(p.erros, []);
    await ctx.close();

    // Com a autorização negada, o convite sai, e Mais explica onde liberar.
    const ctx2 = await navegador.newContext({ ...CELULAR, serviceWorkers: "block" });
    await ctx2.addInitScript(() => { window.__resposta = "denied"; });
    await ctx2.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q === "(display-mode: standalone)" ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : original(q));
      const estado = { permission: sessionStorage.getItem("permissao") || "default" };
      window.Notification = {
        get permission() { return estado.permission; },
        requestPermission: async () => { estado.permission = window.__resposta || "granted"; sessionStorage.setItem("permissao", estado.permission); return estado.permission; },
      };
    });
    const q = await novaPagina(ctx2, base);
    await escolherProva(q);
    await semear(q, [{ nome: "Ponto negado", tentativas: [{ dias: -3, l: "ad" }] }]);
    await q.click('#aviso-lembrete [data-acao="ativar-lembrete"]');
    await q.waitForFunction(() => /não autorizou/.test(document.querySelector("#vivo").textContent));
    assert.equal(await q.locator("#aviso-lembrete").count(), 0);
    await ir(q, "#mais");
    assert.match(await q.innerText("#s-lembrete"), /bloqueadas/);
    assert.deepEqual(q.erros, []);
    await ctx2.close();
  });

  await caso("o caderno convida para a instalação: botão no Chrome, passo a passo no iPhone, e nada depois de instalado", async () => {
    // Chrome: o pedido de instalação chega depois da abertura, e o convite aparece na hora.
    const ctx = await navegador.newContext({ ...CELULAR, serviceWorkers: "block" });
    const p = await novaPagina(ctx, base);
    await escolherProva(p);
    assert.equal(await p.locator("#aviso-instalar").count(), 0);
    const oferecer = (resposta) => p.evaluate((r) => {
      const ev = new Event("beforeinstallprompt", { cancelable: true });
      ev.prompt = () => { window.__pediu = (window.__pediu || 0) + 1; return Promise.resolve(); };
      ev.userChoice = Promise.resolve({ outcome: r });
      window.dispatchEvent(ev);
    }, resposta);
    await oferecer("dismissed");
    await p.waitForSelector("#aviso-instalar");
    assert.match(await p.innerText("#aviso-instalar"), /Instale o caderno/);
    // Recusado na janela do navegador, o convite sai da tela de hoje, e a instalação continua em Mais.
    await p.click('#aviso-instalar [data-acao="instalar"]');
    await p.waitForFunction(() => window.__pediu === 1 && !document.querySelector("#aviso-instalar"));
    await oferecer("accepted");
    await ir(p, "#hoje");
    assert.equal(await p.locator("#aviso-instalar").count(), 0, "depois de recusar, o convite espera 30 dias");
    await ir(p, "#mais");
    await p.click("#instalar");
    await p.waitForFunction(() => /Caderno instalado/.test(document.querySelector("#vivo").textContent));
    await p.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
    await p.waitForFunction(() => /já está instalado/.test(document.querySelector("#s-instalar").innerText));
    assert.deepEqual(p.erros, []);
    await ctx.close();

    // iPhone: sem botão, com o passo a passo. Com registros no Safari, o cartão manda guardar a cópia antes.
    const ctx2 = await navegador.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    const q = await novaPagina(ctx2, base);
    await escolherProva(q);
    assert.match(await q.innerText("#aviso-instalar"), /Adicionar à Tela de Início/);
    assert.equal(await q.locator('#aviso-instalar a[href="#mais/copia"]').count(), 0);
    await semear(q, [{ nome: "Ponto do Safari", tentativas: [{ dias: -2, l: "ad" }] }]);
    assert.equal(await q.locator('#aviso-instalar a[href="#mais/copia"]').count(), 1);
    await q.click('#aviso-instalar [data-acao="dispensar-dica"]');
    await ir(q, "#mais");
    await ir(q, "#hoje");
    assert.equal(await q.locator("#aviso-instalar").count(), 0);
    await ir(q, "#mais");
    assert.match(await q.innerText("#s-instalar"), /Compartilhar/);
    assert.deepEqual(q.erros, []);
    await ctx2.close();

    // Aberto pelo ícone, não há convite nem seção de instalar.
    const ctx3 = await navegador.newContext({ ...CELULAR, serviceWorkers: "block" });
    await ctx3.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (m) => (m === "(display-mode: standalone)" ? { matches: true, media: m, addEventListener() {}, removeEventListener() {} } : original(m));
    });
    const r = await novaPagina(ctx3, base);
    await escolherProva(r);
    assert.equal(await r.locator("#aviso-instalar").count(), 0);
    await ir(r, "#mais");
    assert.equal(await r.locator("#s-instalar").count(), 0);
    await ctx3.close();
  });

  await caso("no celular, os alvos de toque têm pelo menos 44 px, a tela não rola de lado e o foco vai para o título", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await semear(p, [{ nome: "Ponto de teste", tentativas: [{ dias: -2, l: "ec" }] }]);
    for (const destino of ["#hoje", "#registrar", "#questao", "#simulado", "#pontos", "#ponto/" + encodeURIComponent("p-Ponto de teste"), "#mais", "#mais/copia", "#mais/concurso", "#mais/ajuda", "#semana"]) {
      await ir(p, destino);
      if (destino === "#semana") await p.waitForSelector("#tres-numeros");
      const r = await p.evaluate(() => {
        const visivel = (e) => e.offsetParent !== null && !e.closest("details:not([open]) > :not(summary)");
        const pequenos = [...document.querySelectorAll("button, a.botao, nav.pe a, .abas a, label.op span, summary, select, input:not([type=radio]):not([type=checkbox]):not([type=hidden]):not([type=file])")]
          .filter(visivel).filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80));
        return { pequenos, rolaDeLado: document.documentElement.scrollWidth > window.innerWidth + 1, foco: document.activeElement && document.activeElement.tagName, semRotulo: [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((e) => !e.labels || !e.labels.length).map((e) => e.id || e.name) };
      });
      assert.deepEqual(r.pequenos, [], "alvo de toque pequeno em " + destino);
      assert.equal(r.rolaDeLado, false, "a tela rola de lado em " + destino);
      assert.deepEqual(r.semRotulo, [], "campo sem rótulo em " + destino);
      assert.ok(["H1", "INPUT", "SELECT"].includes(r.foco), "o foco não foi para o título nem para o primeiro campo em " + destino + " (" + r.foco + ")");
    }
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await navegador.close();
  servidor.close();
  process.exit(fechar() ? 1 : 0);
})();
