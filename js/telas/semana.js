// Leitura da semana: os três números do curso com a semana anterior ao lado, as recomendações em texto e a decisão.
// Os números, as ressalvas e as recomendações vêm do núcleo. O cálculo roda em segundo plano, para a tela não congelar.

import { $, esc, br, brCurta, plural, num, porcento, ressalvas, textoDoTratamento, NOMES_DAS_FAMILIAS } from "./base.js";

const nota = (p) => ressalvas(p).map((r) => `<p class="apoio nota">${r}</p>`).join("");
const deQuantas = (p) => (p && p.valor !== null ? `${num(p.numerador)} de ${plural(p.questoes, "questão", "questões")}` : "nenhuma questão registrada");

function cartaoPercentual(titulo, explicacao, bloco) {
  const a = bloco.atual, b = bloco.anterior;
  return `<div class="num"><h3>${titulo}</h3>
    <div><b>${porcento(a)}</b><br><span>${deQuantas(a)} nesta semana</span></div>
    <div class="ant"><b>${porcento(b)}</b><br><span>na semana anterior</span></div>
    <p class="apoio nota">${explicacao}</p>${nota(a)}</div>`;
}
function cartaoContagem(titulo, explicacao, bloco) {
  return `<div class="num"><h3>${titulo}</h3>
    <div><b>${num(bloco.atual)}</b><br><span>nesta semana</span></div>
    <div class="ant"><b>${num(bloco.anterior)}</b><br><span>na semana anterior</span></div>
    <p class="apoio nota">${explicacao}</p></div>`;
}

// As recomendações chegam como dado (tipo, números e itens). Aqui elas viram texto.
function textoDaRecomendacao(r, cat) {
  if (r.tipo === "assunto-com-mais-pendencias") {
    const n = r.numeros;
    const pequeno = n.acertoCerteza.atual.valor !== null && n.acertoCerteza.atual.amostraPequena;
    return `<li><b>${esc(cat.nomeDoAssunto(r.itens.assuntoId))}</b>, de ${esc(cat.nomeDaDisciplina(r.itens.disciplinaId))}, é o assunto com mais pendências, já contando o peso da disciplina na prova. Ele tem ${plural(r.itens.pontosEmAberto, "ponto em aberto", "pontos em aberto")}.
      ${n.acertoCerteza.atual.valor === null ? "Você não fez questões dele na semana da leitura" : `Na semana da leitura, o acerto tendo certeza nele foi de ${porcento(n.acertoCerteza.atual)}`}${n.acertoCerteza.anterior.valor === null ? "" : ` (${porcento(n.acertoCerteza.anterior)} na anterior)`}. Nele, ${plural(n.errosQueVoltam.atual, "erro voltou", "erros voltaram")} (${n.errosQueVoltam.anterior} na anterior) e ${plural(n.pontosResolvidos.atual, "ponto foi resolvido", "pontos foram resolvidos")} (${n.pontosResolvidos.anterior} na anterior).${pequeno ? " O percentual tem menos de 10 questões, então não tire conclusão dele." : ""}</li>`;
  }
  if (r.tipo === "causa-dominante") {
    return `<li><b>${esc(r.itens.causa)}</b> é a causa que mais aparece nas últimas quatro semanas: ${r.numeros.tentativas} de ${r.numeros.total} erros e dúvidas, ou ${Math.round(r.numeros.fracao * 100)}%. Ela é da família "${esc(NOMES_DAS_FAMILIAS[r.itens.familia].toLowerCase())}". ${esc(textoDoTratamento(r.itens.causa))}</li>`;
  }
  if (r.tipo === "assuntos-nunca-testados") {
    const nomes = r.itens.assuntoIds.slice(0, 3).map((id) => esc(cat.nomeDoAssunto(id)));
    return `<li><b>${esc(cat.nomeDaDisciplina(r.itens.disciplinaId))}</b> é a disciplina de maior peso que ainda tem assunto sem nenhuma questão. ${r.numeros.assuntos === 1 ? "Falta testar um assunto" : `Faltam ${r.numeros.assuntos} assuntos`}${nomes.length ? `, entre eles: ${nomes.join("; ")}` : ""}. O que nunca foi testado é um risco que você não enxerga.</li>`;
  }
  return "";
}

function barras(linhas) {
  const max = Math.max(1, ...linhas.map((l) => l[1]));
  return `<div class="barras">${linhas.map(([rotulo, valor]) => `<div class="barra"><span>${esc(rotulo)}</span><i style="width:${Math.round(100 * valor / max)}%"></i><em>${num(valor)}</em></div>`).join("")}</div>`;
}

function desenharLeitura(raiz, app, ind, leitura) {
  const cat = app.cat;
  const s = ind.semana;
  const recs = leitura.recomendacoes;
  const sugerido = (recs.find((r) => r.tipo === "assunto-com-mais-pendencias") || { itens: {} }).itens.assuntoId || "";
  const pendentes = ind.pendenciasPonderadas.assuntos.filter((a) => cat.assunto(a.assuntoId) && !cat.assunto(a.assuntoId).provisorio).slice(0, 8);
  const escolhido = app.decisao && app.decisao.semana === s.inicio ? app.decisao.assuntoId : sugerido;
  const opcao = (id) => `<option value="${esc(id)}"${id === escolhido ? " selected" : ""}>${esc(cat.nomeDoAssunto(id))}</option>`;
  const c = ind.constancia;
  const med = ind.medicao;
  const sims = ind.simulados.lista;
  const causas = ind.causas.ultimas4Semanas;
  const sit = ind.situacaoDosPontos.concurso;
  const cob = ind.coberturaDoEdital;
  const semDados = ind.questoesFeitas.total === 0 && !sims.length;

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Leia como foi a sua semana</h1>
      <p class="apoio" id="periodo">A leitura cobre a semana de ${brCurta(s.inicio)} a ${brCurta(s.fim)}, comparada com a de ${brCurta(s.anteriorInicio)} a ${brCurta(s.anteriorFim)}. Ela cabe em 15 minutos e termina numa decisão: onde colocar mais tempo na semana seguinte.</p>
      <p class="apoio">A leitura usa a última semana completa, de segunda a domingo. A semana em andamento entra no domingo, e até agora ela tem ${plural(ind.tendencia.geral[ind.tendencia.geral.length - 1].questoes, "questão", "questões")}.</p></div>
    ${semDados ? `<p class="aviso">Você ainda não registrou questões, então os números abaixo estão vazios. Eles se preenchem conforme você usa o caderno.</p>` : ""}

    <section class="bloco"><h2>Comece pelos três números do curso</h2>
      <div class="tres" id="tres-numeros">
        ${cartaoPercentual("Acerto tendo certeza", "É a parte das questões que você acertou sabendo por quê. Compare só com você mesmo, de uma semana para a outra.", ind.acertoCerteza.semana)}
        ${cartaoContagem("Erros que voltam", "São erros em pontos que já tinham dado erro ou dúvida antes. O tratamento funciona quando este número cai.", ind.errosQueVoltam.semana)}
        ${cartaoContagem("Pontos resolvidos na semana", "São os pontos que receberam alta: dois acertos com certeza, com pelo menos uma semana entre eles.", ind.pontosResolvidosNaSemana.semana)}
      </div>
      ${ind.revisoesAtrasadas.total ? `<p class="apoio">Você tem ${plural(ind.revisoesAtrasadas.total, "revisão atrasada", "revisões atrasadas")}, e a mais antiga venceu em ${br(ind.revisoesAtrasadas.maisAntiga)}.</p>` : ""}
    </section>

    <section class="bloco"><h2>Veja o que os seus registros sugerem</h2>
      ${recs.length ? `<ol id="recomendacoes" class="pilha">${recs.map((r) => textoDaRecomendacao(r, cat)).join("")}</ol>` : `<p class="vazio" id="recomendacoes">Ainda não há registros suficientes para uma sugestão. Continue registrando as sessões e detalhando os erros.</p>`}
    </section>

    <section class="bloco"><h2>Decida qual assunto recebe mais tempo na semana que vem</h2>
      <form id="form-decisao" class="pilha" novalidate>
        <div class="campo"><label for="f-decisao">Qual assunto você escolhe?</label><select id="f-decisao">
          <option value="">Escolha o assunto</option>
          ${pendentes.length ? `<optgroup label="Assuntos com mais pendências">${pendentes.map((a) => opcao(a.assuntoId)).join("")}</optgroup>` : ""}
          ${cat.disciplinas.map((d) => `<optgroup label="${esc(d.nome)}">${cat.assuntosDe(d.id).map((a) => opcao(a.id)).join("")}</optgroup>`).join("")}
        </select></div>
        <div class="linha"><button type="submit" class="pri" id="salvar-decisao">Guardar a decisão</button><span class="apoio" id="msg-decisao" aria-live="polite">${app.decisao && app.decisao.semana === s.inicio ? `Decisão guardada em ${brCurta(app.decisao.em)}.` : ""}</span></div>
        <p class="apoio">A decisão fica na tela de hoje, para você se lembrar dela durante a semana. Para fechar a leitura, <a href="#mais/copia">guarde uma cópia do diário</a>.</p>
      </form>
    </section>

    <section class="bloco" id="s-medicao"><h2>Compare o ponto de partida com a nova medição</h2>
      ${med.comparavel ? `<div class="grade" id="medicoes">
          <div class="num"><span>Ponto de partida, em ${br(med.primeira.data)}</span><b>${porcento(med.primeira.geral)}</b><span>${deQuantas(med.primeira.geral)} com acerto tendo certeza</span></div>
          <div class="num"><span>Medição mais recente, em ${br(med.maisRecente.data)}</span><b>${porcento(med.maisRecente.geral)}</b><span>${deQuantas(med.maisRecente.geral)} com acerto tendo certeza</span></div>
        </div>${nota(med.primeira.geral)}${nota(med.maisRecente.geral)}
        ${med.porDisciplina.length ? `<table><thead><tr><th>Disciplina</th><th class="n">Partida</th><th class="n">Agora</th></tr></thead><tbody>${med.porDisciplina.map((l) => `<tr><td>${esc(cat.nomeDaDisciplina(l.disciplinaId))}</td><td class="n">${porcento(l.primeira)} (${l.primeira.questoes})</td><td class="n">${porcento(l.maisRecente)} (${l.maisRecente.questoes})</td></tr>`).join("")}</tbody></table>
          <p class="apoio">Entre parênteses está o número de questões. Por disciplina são poucas questões, então use a tabela só como pista.</p>` : ""}`
        : med.primeira ? `<div class="grade" id="medicoes"><div class="num"><span>Ponto de partida, em ${br(med.primeira.data)}</span><b>${porcento(med.primeira.geral)}</b><span>${deQuantas(med.primeira.geral)} com acerto tendo certeza</span></div></div>
          <p class="apoio">Quando você refizer a medição, em outro dia, os dois resultados aparecem aqui lado a lado.</p>`
          : `<p class="vazio">Você ainda não registrou o ponto de partida: 30 questões do seu concurso, feitas do jeito de sempre.</p>`}
      <div class="linha"><a class="botao" href="#registrar?tipo=medicao">${med.primeira ? "Registrar uma nova medição" : "Registrar o ponto de partida"}</a></div>
    </section>

    <section class="bloco"><h2>Se quiser, olhe os números de apoio</h2>
      <details><summary>Volume e constância</summary><div class="pilha">
        <div class="grade">
          <div class="num"><b>${num(ind.questoesFeitas.semana.atual.total)}</b><span>questões nesta semana, e ${num(ind.questoesFeitas.semana.anterior.total)} na anterior.</span></div>
          <div class="num"><b>${num(c.questoesPorDia.hoje)}</b><span>questões hoje${c.questoesPorDia.meta !== null ? `, para uma meta de ${num(c.questoesPorDia.meta)} respondidas` : ""}.</span></div>
          <div class="num"><b>${c.diasComEstudo7} de 7</b><span>dias com estudo, e ${c.diasComEstudo30} dos últimos 30.</span></div>
          <div class="num"><b>${plural(c.sequenciaAtual, "dia", "dias")}</b><span>seguidos com estudo.</span></div>
          <div class="num"><b>${c.diasComRevisaoEmDia.dias} de ${c.diasComRevisaoEmDia.de}</b><span>dias com a revisão em dia.</span></div>
          <div class="num"><b>${num(Math.round(c.questoesPorDia.mediaUltimos7))}</b><span>questões por dia, na média dos últimos 7 dias.</span></div>
        </div>
        <p class="apoio">A meta do dia conta questões respondidas e revisão em dia. O caderno não usa meta de acerto, porque ela empurra para a questão fácil.</p>
      </div></details>
      <details><summary>Causas dos erros nas últimas quatro semanas</summary><div class="pilha">
        ${causas.total ? `<h3>Por família</h3>${barras(Object.keys(NOMES_DAS_FAMILIAS).map((f) => [NOMES_DAS_FAMILIAS[f], causas.familias[f] || 0]))}
          <h3>Por causa</h3>${barras(Object.entries(causas.causas))}` : `<p class="vazio">Nenhum erro ou dúvida com causa nas últimas quatro semanas.</p>`}
        ${ind.causas.semCausa ? `<p class="apoio">${plural(ind.causas.semCausa, "registro antigo está", "registros antigos estão")} sem causa. Você completa pela tela de cada ponto.</p>` : ""}
      </div></details>
      <details><summary>Pendências por disciplina</summary><div class="pilha">
        <p class="apoio">Hoje são ${plural(sit.tratar, "ponto", "pontos")} em falta tratar, ${sit.acomp} em acompanhamento, ${sit.resolvido} ${sit.resolvido === 1 ? "resolvido" : "resolvidos"} e ${sit.voltarTeoria} com a marca de voltar à teoria.</p>
        ${ind.pendenciasPonderadas.disciplinas.length ? `<table><thead><tr><th>Disciplina</th><th class="n">Pontos em aberto</th><th class="n">Peso na prova</th></tr></thead><tbody>${ind.pendenciasPonderadas.disciplinas.map((l) => `<tr><td>${esc(cat.nomeDaDisciplina(l.disciplinaId))}</td><td class="n">${l.pontos}</td><td class="n">${Math.round(l.pesoRelativo * 100)}%</td></tr>`).join("")}</tbody></table>
          <p class="apoio">A lista está em ordem de pontos em aberto vezes o peso da disciplina.</p>` : `<p class="vazio">Nenhum ponto em aberto.</p>`}
      </div></details>
      <details><summary>Cobertura do edital</summary><div class="pilha">
        <p>Você já fez questão de ${cob.concurso.testados} dos ${plural(cob.concurso.total, "assunto", "assuntos")} do edital.</p>
        <table><thead><tr><th>Disciplina</th><th class="n">Assuntos testados</th></tr></thead><tbody>${cat.disciplinas.filter((d) => cob.porDisciplina[d.id]).map((d) => `<tr><td>${esc(d.nome)}</td><td class="n">${cob.porDisciplina[d.id].testados} de ${cob.porDisciplina[d.id].total}</td></tr>`).join("")}</tbody></table>
      </div></details>
      <details><summary>Outros percentuais</summary><div class="pilha">
        <table><thead><tr><th>Indicador</th><th class="n">Geral</th><th class="n">Questões</th></tr></thead><tbody>
          <tr><td>Acerto tendo certeza</td><td class="n">${porcento(ind.acertoCerteza.geral)}</td><td class="n">${num(ind.acertoCerteza.geral.questoes)}</td></tr>
          <tr><td>Acerto total, com certeza ou na dúvida</td><td class="n">${porcento(ind.acertoTotal.geral)}</td><td class="n">${num(ind.acertoTotal.geral.questoes)}</td></tr>
          <tr><td>Calibração da certeza: acertos entre as respostas dadas com certeza</td><td class="n">${porcento(ind.calibracaoDaCerteza.geral)}</td><td class="n">${num(ind.calibracaoDaCerteza.geral.questoes)}</td></tr>
          <tr><td>Aproveitamento na dúvida: acertos entre as respostas dadas na dúvida</td><td class="n">${porcento(ind.aproveitamentoNaDuvida.geral)}</td><td class="n">${num(ind.aproveitamentoNaDuvida.geral.questoes)}</td></tr>
        </tbody></table>
        <p class="apoio">O acerto total engana na fase de aprendizado, e por isso fica só como apoio. Percentual com menos de 10 questões não permite conclusão.</p>
      </div></details>
      <details><summary>Últimas 12 semanas</summary><div class="pilha">
        <table><thead><tr><th>Semana de</th><th class="n">Questões</th><th class="n">Acerto tendo certeza</th></tr></thead><tbody>${ind.tendencia.geral.slice().reverse().map((p) => `<tr><td>${brCurta(p.inicio)}${p.parcial ? " (em andamento)" : ""}</td><td class="n">${num(p.questoes)}</td><td class="n">${p.acertoCerteza.valor === null ? "" : porcento(p.acertoCerteza) + (p.acertoCerteza.amostraPequena ? " *" : "")}</td></tr>`).join("")}</tbody></table>
        <p class="apoio">O asterisco marca a semana com menos de 10 questões.</p>
      </div></details>
      <details${sims.length ? " open" : ""}><summary>Simulados</summary><div class="pilha" id="simulados">
        ${sims.length ? sims.slice().reverse().map((x) => `<div class="cartao"><div class="topo"><b>${esc(x.nome || "Simulado")}</b><span class="data">${br(x.data)}</span></div>
          <p class="apoio">Você acertou ${x.acertos} e errou ${x.erros} de ${plural(x.total, "questão", "questões")}, com ${x.brancos} em branco. Nota bruta: ${x.notaBruta}.${x.notaLiquida !== x.notaBruta ? ` Nota líquida, com a errada anulando a certa: ${x.notaLiquida}.` : ""}${x.tempo.usadoMinutos !== null ? ` Tempo: ${x.tempo.usadoMinutos} minutos${x.tempo.limiteMinutos ? ` de ${x.tempo.limiteMinutos}` : ""}.` : ""}</p>
          <div class="linha"><a class="botao" href="#questao?simulado=${encodeURIComponent(x.simuladoId)}">Registrar um erro deste simulado</a></div></div>`).join("")
          : `<p class="vazio">Nenhum simulado registrado.</p>`}
        <div class="linha"><a class="botao" href="#simulado">Registrar um simulado</a></div>
      </div></details>
    </section>`;

  $("#form-decisao", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const assuntoId = $("#f-decisao", raiz).value;
    if (!assuntoId) {
      $("#msg-decisao", raiz).textContent = "Escolha um assunto para guardar a decisão.";
      return;
    }
    await app.salvarDecisao({ semana: s.inicio, assuntoId, em: app.hoje });
    $("#msg-decisao", raiz).textContent = `Decisão guardada: mais tempo em ${cat.nomeDoAssunto(assuntoId)}.`;
  });
}

export function desenhar(raiz, rota, app) {
  raiz.innerHTML = `<h1 tabindex="-1">Leia como foi a sua semana</h1><p class="apoio" aria-live="polite">Calculando os números da semana.</p>`;
  const versao = app.caderno.versao;
  app.caderno.calcularEmSegundoPlano(app.hoje, { partes: ["indicadores", "leituraDaSemana"] }).then((r) => {
    if (!raiz.isConnected) return;
    // Se o diário mudou durante o cálculo, vale o cálculo feito agora, na própria tela.
    const atual = app.caderno.versao === versao ? r : app.calc;
    desenharLeitura(raiz, app, atual.indicadores, atual.leituraDaSemana);
    $("h1", raiz).focus({ preventScroll: true });
  }).catch((e) => {
    console.error(e);
    if (raiz.isConnected) desenharLeitura(raiz, app, app.calc.indicadores, app.calc.leituraDaSemana);
  });
}
