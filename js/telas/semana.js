// Leitura da semana: os três números do curso com a semana anterior ao lado, as recomendações em texto e a decisão.
// Os números, as ressalvas e as recomendações vêm do núcleo. O cálculo roda em segundo plano, para a tela não congelar.

import { $, esc, br, brCurta, plural, num, porcento, ressalvas, textoDoTratamento, NOMES_DAS_FAMILIAS } from "./base.js";

const nota = (p) => ressalvas(p).map((r) => `<p class="apoio nota">${r}</p>`).join("");
const deQuantas = (p) => (p && p.valor !== null ? `${num(p.numerador)} de ${plural(p.questoes, "questão", "questões")}` : "sem questões");

function cartaoPercentual(titulo, explicacao, bloco) {
  const a = bloco.atual, b = bloco.anterior;
  return `<div class="num"><h3>${titulo}</h3>
    <div><b>${porcento(a)}</b><br><span>${deQuantas(a)}</span></div>
    <div class="ant"><b>${porcento(b)}</b><br><span>semana anterior</span></div>${nota(a)}</div>`;
}
function cartaoContagem(titulo, explicacao, bloco) {
  return `<div class="num"><h3>${titulo}</h3>
    <div><b>${num(bloco.atual)}</b><br><span>${explicacao}</span></div>
    <div class="ant"><b>${num(bloco.anterior)}</b><br><span>semana anterior</span></div></div>`;
}

// As recomendações chegam como dado (tipo, números e itens). Aqui elas viram texto.
function textoDaRecomendacao(r, cat) {
  if (r.tipo === "assunto-com-mais-pendencias") {
    const n = r.numeros;
    const ac = n.acertoCerteza;
    const acerto = ac.atual.valor === null ? "sem questões na semana"
      : `acerto com certeza de ${porcento(ac.atual)}${ac.anterior.valor === null ? "" : ` (${porcento(ac.anterior)} antes)`}${ac.atual.amostraPequena ? ", com menos de 10 questões" : ""}`;
    return `<li><b>${esc(cat.nomeDoAssunto(r.itens.assuntoId))}</b> (${esc(cat.nomeDaDisciplina(r.itens.disciplinaId))}) é o assunto com mais pendências: ${plural(r.itens.pontosEmAberto, "ponto em aberto", "pontos em aberto")}. Nele: ${acerto}, ${plural(n.errosQueVoltam.atual, "erro voltou", "erros voltaram")} (${n.errosQueVoltam.anterior} antes), ${plural(n.pontosResolvidos.atual, "ponto resolvido", "pontos resolvidos")} (${n.pontosResolvidos.anterior} antes).</li>`;
  }
  if (r.tipo === "causa-dominante") {
    return `<li><b>${esc(r.itens.causa)}</b> é a causa de ${r.numeros.tentativas} dos ${r.numeros.total} erros das últimas 4 semanas (${Math.round(r.numeros.fracao * 100)}%). ${esc(textoDoTratamento(r.itens.causa))}</li>`;
  }
  if (r.tipo === "assuntos-nunca-testados") {
    const nomes = r.itens.assuntoIds.slice(0, 3).map((id) => esc(cat.nomeDoAssunto(id)));
    return `<li><b>${esc(cat.nomeDaDisciplina(r.itens.disciplinaId))}</b> tem ${plural(r.numeros.assuntos, "assunto nunca testado", "assuntos nunca testados")}${nomes.length ? `: ${nomes.join("; ")}${r.numeros.assuntos > nomes.length ? "; e outros" : ""}` : ""}.</li>`;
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

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Semana de ${brCurta(s.inicio)} a ${brCurta(s.fim)}</h1>
      <p class="apoio" id="periodo">Comparada com ${brCurta(s.anteriorInicio)} a ${brCurta(s.anteriorFim)}. A semana em andamento tem ${plural(ind.tendencia.geral[ind.tendencia.geral.length - 1].questoes, "questão", "questões")} e entra no domingo.</p></div>
    ${semDados ? `<p class="aviso">Sem questões registradas ainda.</p>` : ""}

    <section class="bloco"><h2>Os três números</h2>
      <div class="tres" id="tres-numeros">
        ${cartaoPercentual("Acerto tendo certeza", "", ind.acertoCerteza.semana)}
        ${cartaoContagem("Erros que voltam", "em pontos já errados antes", ind.errosQueVoltam.semana)}
        ${cartaoContagem("Pontos resolvidos", "receberam alta", ind.pontosResolvidosNaSemana.semana)}
      </div>
      ${ind.revisoesAtrasadas.total ? `<p class="apoio">${plural(ind.revisoesAtrasadas.total, "revisão atrasada", "revisões atrasadas")}, a mais antiga desde ${br(ind.revisoesAtrasadas.maisAntiga)}.</p>` : ""}
    </section>

    <section class="bloco"><h2>Sugestões</h2>
      ${recs.length ? `<ol id="recomendacoes" class="pilha">${recs.map((r) => textoDaRecomendacao(r, cat)).join("")}</ol>` : `<p class="vazio" id="recomendacoes">Ainda sem registros suficientes.</p>`}
    </section>

    <section class="bloco"><h2>Foco da próxima semana</h2>
      <form id="form-decisao" class="pilha" novalidate>
        <div class="campo"><label for="f-decisao">Assunto que recebe mais tempo</label><select id="f-decisao">
          <option value="">Escolha o assunto</option>
          ${pendentes.length ? `<optgroup label="Mais pendências">${pendentes.map((a) => opcao(a.assuntoId)).join("")}</optgroup>` : ""}
          ${cat.disciplinas.map((d) => `<optgroup label="${esc(d.nome)}">${cat.assuntosDe(d.id).map((a) => opcao(a.id)).join("")}</optgroup>`).join("")}
        </select></div>
        <div class="linha"><button type="submit" class="pri" id="salvar-decisao">Guardar</button><span class="apoio" id="msg-decisao" aria-live="polite">${app.decisao && app.decisao.semana === s.inicio ? `Guardado em ${brCurta(app.decisao.em)}.` : ""}</span></div>
        <p class="apoio">Para fechar a leitura, <a href="#mais/copia">guarde uma cópia do diário</a>.</p>
      </form>
    </section>

    <section class="bloco" id="s-medicao"><h2>Medição</h2>
      ${med.comparavel ? `<div class="grade" id="medicoes">
          <div class="num"><span>Ponto de partida, ${br(med.primeira.data)}</span><b>${porcento(med.primeira.geral)}</b><span>${deQuantas(med.primeira.geral)}</span></div>
          <div class="num"><span>Mais recente, ${br(med.maisRecente.data)}</span><b>${porcento(med.maisRecente.geral)}</b><span>${deQuantas(med.maisRecente.geral)}</span></div>
        </div>${nota(med.primeira.geral)}${nota(med.maisRecente.geral)}
        ${med.porDisciplina.length ? `<table><thead><tr><th>Disciplina</th><th class="n">Partida</th><th class="n">Agora</th></tr></thead><tbody>${med.porDisciplina.map((l) => `<tr><td>${esc(cat.nomeDaDisciplina(l.disciplinaId))}</td><td class="n">${porcento(l.primeira)} (${l.primeira.questoes})</td><td class="n">${porcento(l.maisRecente)} (${l.maisRecente.questoes})</td></tr>`).join("")}</tbody></table>
          <p class="apoio">Entre parênteses, o número de questões. Com poucas, vale só como pista.</p>` : ""}`
        : med.primeira ? `<div class="grade" id="medicoes"><div class="num"><span>Ponto de partida, ${br(med.primeira.data)}</span><b>${porcento(med.primeira.geral)}</b><span>${deQuantas(med.primeira.geral)}</span></div></div>`
          : `<p class="vazio">Sem ponto de partida ainda (30 questões do seu concurso).</p>`}
      <div class="linha"><a class="botao" href="#registrar?tipo=medicao">${med.primeira ? "Nova medição" : "Registrar ponto de partida"}</a></div>
    </section>

    <section class="bloco"><h2>Mais números</h2>
      <details><summary>Volume e constância</summary><div class="pilha">
        <div class="grade">
          <div class="num"><b>${num(ind.questoesFeitas.semana.atual.total)}</b><span>questões nesta semana, e ${num(ind.questoesFeitas.semana.anterior.total)} na anterior.</span></div>
          <div class="num"><b>${num(c.questoesPorDia.hoje)}</b><span>questões hoje${c.questoesPorDia.meta !== null ? `, para uma meta de ${num(c.questoesPorDia.meta)} respondidas` : ""}.</span></div>
          <div class="num"><b>${c.diasComEstudo7} de 7</b><span>dias com estudo, e ${c.diasComEstudo30} dos últimos 30.</span></div>
          <div class="num"><b>${plural(c.sequenciaAtual, "dia", "dias")}</b><span>seguidos com estudo.</span></div>
          <div class="num"><b>${c.diasComRevisaoEmDia.dias} de ${c.diasComRevisaoEmDia.de}</b><span>dias com a revisão em dia.</span></div>
          <div class="num"><b>${num(Math.round(c.questoesPorDia.mediaUltimos7))}</b><span>questões por dia, na média dos últimos 7 dias.</span></div>
        </div>
      </div></details>
      <details><summary>Causas dos erros (4 semanas)</summary><div class="pilha">
        ${causas.total ? `<h3>Por família</h3>${barras(Object.keys(NOMES_DAS_FAMILIAS).map((f) => [NOMES_DAS_FAMILIAS[f], causas.familias[f] || 0]))}
          <h3>Por causa</h3>${barras(Object.entries(causas.causas))}` : `<p class="vazio">Nenhum erro com causa no período.</p>`}
        ${ind.causas.semCausa ? `<p class="apoio">${plural(ind.causas.semCausa, "registro antigo", "registros antigos")} sem causa.</p>` : ""}
      </div></details>
      <details><summary>Pendências por disciplina</summary><div class="pilha">
        <p class="apoio">Falta tratar: ${sit.tratar}. Em acompanhamento: ${sit.acomp}. Resolvidos: ${sit.resolvido}. Voltar à teoria: ${sit.voltarTeoria}.</p>
        ${ind.pendenciasPonderadas.disciplinas.length ? `<table><thead><tr><th>Disciplina</th><th class="n">Pontos em aberto</th><th class="n">Peso na prova</th></tr></thead><tbody>${ind.pendenciasPonderadas.disciplinas.map((l) => `<tr><td>${esc(cat.nomeDaDisciplina(l.disciplinaId))}</td><td class="n">${l.pontos}</td><td class="n">${Math.round(l.pesoRelativo * 100)}%</td></tr>`).join("")}</tbody></table>` : `<p class="vazio">Nenhum ponto em aberto.</p>`}
      </div></details>
      <details><summary>Cobertura do edital</summary><div class="pilha">
        <p>${cob.concurso.testados} de ${plural(cob.concurso.total, "assunto testado", "assuntos testados")}.</p>
        <table><thead><tr><th>Disciplina</th><th class="n">Assuntos testados</th></tr></thead><tbody>${cat.disciplinas.filter((d) => cob.porDisciplina[d.id]).map((d) => `<tr><td>${esc(d.nome)}</td><td class="n">${cob.porDisciplina[d.id].testados} de ${cob.porDisciplina[d.id].total}</td></tr>`).join("")}</tbody></table>
      </div></details>
      <details><summary>Outros percentuais</summary><div class="pilha">
        <table><thead><tr><th>Indicador</th><th class="n">Geral</th><th class="n">Questões</th></tr></thead><tbody>
          <tr><td>Acerto tendo certeza</td><td class="n">${porcento(ind.acertoCerteza.geral)}</td><td class="n">${num(ind.acertoCerteza.geral.questoes)}</td></tr>
          <tr><td>Acerto total</td><td class="n">${porcento(ind.acertoTotal.geral)}</td><td class="n">${num(ind.acertoTotal.geral.questoes)}</td></tr>
          <tr><td>Acertos quando tive certeza</td><td class="n">${porcento(ind.calibracaoDaCerteza.geral)}</td><td class="n">${num(ind.calibracaoDaCerteza.geral.questoes)}</td></tr>
          <tr><td>Acertos quando tive dúvida</td><td class="n">${porcento(ind.aproveitamentoNaDuvida.geral)}</td><td class="n">${num(ind.aproveitamentoNaDuvida.geral.questoes)}</td></tr>
        </tbody></table>
        <p class="apoio">O acerto total engana na fase de aprendizado.</p>
      </div></details>
      <details><summary>Últimas 12 semanas</summary><div class="pilha">
        <table><thead><tr><th>Semana de</th><th class="n">Questões</th><th class="n">Acerto tendo certeza</th></tr></thead><tbody>${ind.tendencia.geral.slice().reverse().map((p) => `<tr><td>${brCurta(p.inicio)}${p.parcial ? " (em andamento)" : ""}</td><td class="n">${num(p.questoes)}</td><td class="n">${p.acertoCerteza.valor === null ? "" : porcento(p.acertoCerteza) + (p.acertoCerteza.amostraPequena ? " *" : "")}</td></tr>`).join("")}</tbody></table>
        <p class="apoio">* Menos de 10 questões.</p>
      </div></details>
      <details${sims.length ? " open" : ""}><summary>Simulados</summary><div class="pilha" id="simulados">
        ${sims.length ? sims.slice().reverse().map((x) => `<div class="cartao"><div class="topo"><b>${esc(x.nome || "Simulado")}</b><span class="data">${br(x.data)}</span></div>
          <p class="apoio">${x.acertos} acertos, ${x.erros} erros e ${x.brancos} em branco, de ${x.total}.${x.notaLiquida !== x.notaBruta ? ` Nota líquida: ${x.notaLiquida}.` : ""}${x.tempo.usadoMinutos !== null ? ` Tempo: ${x.tempo.usadoMinutos} minutos${x.tempo.limiteMinutos ? ` de ${x.tempo.limiteMinutos}` : ""}.` : ""}</p>
          <div class="linha"><a class="botao" href="#questao?simulado=${encodeURIComponent(x.simuladoId)}">Registrar erro</a></div></div>`).join("")
          : `<p class="vazio">Nenhum simulado registrado.</p>`}
        <div class="linha"><a class="botao" href="#simulado">Registrar simulado</a></div>
      </div></details>
    </section>`;

  $("#form-decisao", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const assuntoId = $("#f-decisao", raiz).value;
    if (!assuntoId) {
      $("#msg-decisao", raiz).textContent = "Escolha um assunto.";
      return;
    }
    await app.salvarDecisao({ semana: s.inicio, assuntoId, em: app.hoje });
    $("#msg-decisao", raiz).textContent = "Guardado. O foco aparece na tela de hoje.";
  });
}

export function desenhar(raiz, rota, app) {
  raiz.innerHTML = `<h1 tabindex="-1">Semana</h1><p class="apoio" aria-live="polite">Calculando.</p>`;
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
