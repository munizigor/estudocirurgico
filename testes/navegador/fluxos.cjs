// Teste no navegador (Chromium, com tela de celular): os fluxos do método nas telas novas.
// Sessão em lote e detalhamento, causa obrigatória, teto da revisão, novo exame, volta à teoria, alta,
// leitura da semana, medição, simulado e tamanho dos alvos de toque. Roda com: npm run teste:navegador

const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright");
const { servir, diaIso, pronto, novaPagina, ir, escolherProva, marcar, preencherQuestao, lerBanco, corredor } = require("./apoio.cjs");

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
    await ir(p, "#registrar");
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
    assert.match(await p.innerText("#vivo"), /O ponto recebeu alta\. Volta em/);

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
    await ir(p, "#registrar");
    await registrarSessao(p, { total: 20, acertos: 20, data: s.inicio });
    await ir(p, "#registrar");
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
    assert.match(cartoes[2], /Pontos resolvidos 1 nesta semana 0 semana anterior/);
    assert.match(await p.innerText("#recomendacoes"), /Coloque mais tempo em/);
    // O cartão de foco guarda a decisão da semana num toque.
    await p.click("#recomendacoes button[data-foco-assunto]");
    await p.waitForFunction(() => /Guardado/.test(document.querySelector("#msg-decisao").textContent));
    // O caderno não usa meta de acerto, não projeta nota e não compara alunos.
    assert.doesNotMatch(await p.innerText("#tela"), /nota projetada|ranking|outros candidatos|meta de acerto de/i);
    await p.click("#salvar-decisao");
    await p.waitForFunction(() => /Guardado/.test(document.querySelector("#msg-decisao").textContent));
    await ir(p, "#hoje");
    assert.match(await p.innerText("#decisao"), /Foco da semana/);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("quem refaz o ponto de partida vê os dois resultados lado a lado", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await ir(p, "#registrar?tipo=medicao");
    await registrarSessao(p, { total: 30, acertos: 12, data: diaIso(-20) });
    // As questões que sobraram vão para o detalhamento, como em qualquer sessão. A medição já vale com os números da sessão.
    await p.waitForFunction(() => location.hash.startsWith("#detalhar/"));
    await ir(p, "#registrar?tipo=medicao");
    await p.waitForFunction(() => document.querySelectorAll("#medicoes .num").length === 1);
    await registrarSessao(p, { total: 30, acertos: 21 });
    await p.waitForFunction(() => location.hash.startsWith("#detalhar/"));
    await ir(p, "#registrar?tipo=medicao");
    await p.waitForFunction(() => document.querySelectorAll("#medicoes .num").length === 2);
    await ir(p, "#semana");
    await p.waitForSelector("#medicoes");
    const lado = await p.locator("#medicoes .num").evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, " ")));
    assert.equal(lado.length, 2);
    assert.match(lado[0], /Ponto de partida.*40%.*12 de 30 questões/);
    assert.match(lado[1], /Mais recente.*70%.*21 de 30 questões/);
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
    await p.fill("#s-erros-0", "3");
    await p.fill("#s-acertos-1", "9");
    await p.fill("#s-erros-1", "9");
    await p.click("#salvar");
    assert.match(await p.innerText("#erros"), /acertos e erros passam do total/);
    await p.fill("#s-erros-1", "0");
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
    await ir(p, "#semana");
    await p.waitForSelector("#simulados");
    assert.match(await p.innerText("#simulados"), /15 acertos, 3 erros e 2 em branco, de 20/);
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
    await ir(p, "#questao");
    await p.selectOption("#f-disc", { label: "Direito Penal" });
    await p.fill("#f-ponto", "Erro de tipo");
    await p.selectOption("#f-assunto", "__novo");
    await p.fill("#f-assunto-novo", "Teoria do crime");
    await preencherQuestao(p, { marquei: "Certo", gabarito: "Errado" });
    await p.click("#salvar");
    await p.waitForFunction(() => window.cadernoApp.caderno.diario.tentativas.length === 1);
    await p.reload();
    await pronto(p);
    const banco = await lerBanco(p);
    assert.equal(banco.assuntos.find((a) => a.nome === "Teoria do crime").disciplinaId, banco.disciplinas.find((d) => d.nome === "Direito Penal").id);
    assert.equal(banco.pontos[0].assuntoId, banco.assuntos[0].id);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("no celular, os alvos de toque têm pelo menos 44 px, a tela não rola de lado e o foco vai para o título", async () => {
    const { ctx, p } = await abrirComProva(navegador, base);
    await semear(p, [{ nome: "Ponto de teste", tentativas: [{ dias: -2, l: "ec" }] }]);
    for (const destino of ["#hoje", "#registrar", "#questao", "#simulado", "#pontos", "#ponto/" + encodeURIComponent("p-Ponto de teste"), "#mais", "#mais/copia", "#mais/concurso", "#mais/edital", "#semana"]) {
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
